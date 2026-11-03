package com.nexus.backend.bid.service;

import com.nexus.backend.auction.event.AuctionChangedEvent;
import com.nexus.backend.common.exception.ApiException;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Đẩy giá mới cho người đang xem phòng đấu giá qua SSE, thay cho việc mỗi người tự hỏi server.
 *
 * Mỗi phiên chỉ đọc DB tối đa một lần cho mỗi FLUSH (mặc định 1 giây) dù có bao nhiêu người xem, và nhiều lần đổi giá
 * trong một FLUSH được gộp thành một lần đẩy. Mỗi người xem có luồng gửi riêng (virtual thread), chỉ giữ dữ liệu mới
 * nhất nên client chậm không làm chậm người khác và không làm đầy bộ nhớ.
 *
 * Danh sách người xem nằm trong bộ nhớ: đủ cho 1 instance, khi scale ngang cần thêm pub/sub (vd: Redis).
 */
@Slf4j
@Service
public class AuctionStreamService {

    private static final String AUCTION_NOT_OPEN = "Auction is not open";
    private static final long EMITTER_TIMEOUT_MS = 30 * 60 * 1000L;
    private static final int MAX_STREAMS_PER_USER = 5;

    private final AuctionRoomService roomService;
    private final int maxStreams;

    private final ConcurrentHashMap<Long, Set<Viewer>> viewers = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, AtomicInteger> streamsPerUser = new ConcurrentHashMap<>();
    private final AtomicInteger totalStreams = new AtomicInteger();
    /** Phiên vừa đổi: phải đọc lại DB và gửi cho mọi người xem. */
    private final Set<Long> changed = ConcurrentHashMap.newKeySet();
    /** Phiên có người mới vào: chỉ cần gửi cho người mới, dùng được cache. */
    private final Set<Long> joined = ConcurrentHashMap.newKeySet();
    private final ExecutorService sender = Executors.newVirtualThreadPerTaskExecutor();

    public AuctionStreamService(AuctionRoomService roomService,
                                @Value("${app.auction.max-streams:5000}") int maxStreams) {
        this.roomService = roomService;
        this.maxStreams = maxStreams;
    }

    /** Một kết nối SSE; pending + sending bảo đảm mỗi người xem chỉ có một luồng gửi tại một thời điểm. */
    private static final class Viewer {
        final Long auctionId;
        final Long userId;
        final SseEmitter emitter;
        final AtomicReference<AuctionRoomSnapshot> pending = new AtomicReference<>();
        final AtomicBoolean sending = new AtomicBoolean();
        final AtomicBoolean removed = new AtomicBoolean();
        volatile long lastVersion;

        Viewer(Long auctionId, Long userId, SseEmitter emitter) {
            this.auctionId = auctionId;
            this.userId = userId;
            this.emitter = emitter;
        }
    }

    public SseEmitter subscribe(Long userId, String auctionPublicId) {
        Long auctionId = roomService.parseAuctionId(auctionPublicId);
        if (!roomService.snapshot(auctionId).isActive()) {
            throw new ApiException(HttpStatus.GONE, AUCTION_NOT_OPEN);
        }
        reserveSlot(userId);

        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        Viewer viewer = new Viewer(auctionId, userId, emitter);
        emitter.onCompletion(() -> remove(viewer));
        emitter.onError(ex -> remove(viewer));
        emitter.onTimeout(emitter::complete);
        viewers.compute(auctionId, (id, set) -> {
            Set<Viewer> current = set != null ? set : ConcurrentHashMap.newKeySet();
            current.add(viewer);
            return current;
        });

        try {
            // Gửi ngay để trình duyệt biết đã kết nối; thời gian nối lại ngẫu nhiên để tránh dồn cục khi server khởi động lại
            emitter.send(SseEmitter.event().comment("connected").reconnectTime(ThreadLocalRandom.current().nextLong(2_000, 8_000)));
        } catch (IOException ex) {
            remove(viewer);
            return emitter;
        }
        joined.add(auctionId);
        return emitter;
    }

    private void reserveSlot(Long userId) {
        if (totalStreams.incrementAndGet() > maxStreams) {
            totalStreams.decrementAndGet();
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Too many live connections");
        }
        AtomicInteger mine = streamsPerUser.computeIfAbsent(userId, id -> new AtomicInteger());
        if (mine.incrementAndGet() > MAX_STREAMS_PER_USER) {
            mine.decrementAndGet();
            totalStreams.decrementAndGet();
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many live connections");
        }
    }

    private void remove(Viewer viewer) {
        if (!viewer.removed.compareAndSet(false, true)) {
            return;
        }
        viewers.computeIfPresent(viewer.auctionId, (id, set) -> {
            set.remove(viewer);
            return set.isEmpty() ? null : set;
        });
        totalStreams.decrementAndGet();
        streamsPerUser.computeIfPresent(viewer.userId, (id, count) -> count.decrementAndGet() <= 0 ? null : count);
    }

    /** Chạy sau khi commit để người xem không bao giờ thấy giá của transaction bị rollback. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onAuctionChanged(AuctionChangedEvent event) {
        roomService.evict(event.auctionId());
        if (viewers.containsKey(event.auctionId())) {
            changed.add(event.auctionId());
        }
    }

    @Scheduled(fixedDelayString = "${app.auction.stream-flush-ms:1000}", initialDelay = 1000)
    public void flush() {
        for (Long auctionId : List.copyOf(changed)) {
            flush(auctionId, true);
        }
        for (Long auctionId : List.copyOf(joined)) {
            flush(auctionId, false);
        }
    }

    private void flush(Long auctionId, boolean fresh) {
        // Xoá trước khi đọc DB: phiên đổi tiếp trong lúc đọc sẽ được thêm lại và đẩy ở lần sau
        (fresh ? changed : joined).remove(auctionId);
        Set<Viewer> audience = viewers.get(auctionId);
        if (audience == null) {
            return;
        }
        AuctionRoomSnapshot snapshot;
        try {
            snapshot = fresh ? roomService.rebuild(auctionId) : roomService.snapshot(auctionId);
        } catch (Exception ex) {
            log.warn("Không đọc được dữ liệu phòng đấu giá {}, sẽ thử lại ở lần sau: {}", auctionId, ex.getMessage());
            (fresh ? changed : joined).add(auctionId);
            return;
        }
        for (Viewer viewer : audience) {
            if (viewer.lastVersion < snapshot.version()) {
                viewer.lastVersion = snapshot.version();
                viewer.pending.set(snapshot);
                if (viewer.sending.compareAndSet(false, true)) {
                    sender.execute(() -> pump(viewer));
                }
            }
        }
    }

    private void pump(Viewer viewer) {
        try {
            while (true) {
                AuctionRoomSnapshot snapshot = viewer.pending.getAndSet(null);
                if (snapshot == null) {
                    viewer.sending.set(false);
                    // Có dữ liệu mới rơi vào đúng lúc vừa nhả cờ thì nhận lại việc gửi
                    if (viewer.pending.get() == null || !viewer.sending.compareAndSet(false, true)) {
                        return;
                    }
                    continue;
                }
                viewer.emitter.send(SseEmitter.event()
                        .name("update")
                        .id(Long.toString(snapshot.version()))
                        .data(snapshot.forViewer(viewer.userId), MediaType.APPLICATION_JSON));
                if (!snapshot.isActive()) {
                    viewer.emitter.complete(); // phiên đã đóng: FE nhận trạng thái mới rồi không cần nối lại
                    remove(viewer);
                    return;
                }
            }
        } catch (IOException | IllegalStateException ex) {
            remove(viewer); // client đã ngắt kết nối
        }
    }

    /** Comment định kỳ để proxy không cắt kết nối rảnh và server phát hiện được client đã mất. */
    @Scheduled(fixedRateString = "${app.auction.stream-heartbeat-ms:25000}", initialDelay = 25000)
    public void heartbeat() {
        viewers.values().forEach(set -> set.forEach(viewer -> sender.execute(() -> {
            try {
                viewer.emitter.send(SseEmitter.event().comment("ping"));
            } catch (IOException | IllegalStateException ex) {
                remove(viewer);
            }
        })));
    }

    /** Dùng ContextClosedEvent thay vì @PreDestroy: kết nối mở sẽ làm graceful shutdown của web server phải chờ hết hạn. */
    @EventListener(ContextClosedEvent.class)
    public void closeAll() {
        viewers.values().forEach(set -> set.forEach(viewer -> viewer.emitter.complete()));
        sender.shutdown();
    }
}
