package com.nexus.backend.review.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.review.dto.ProductSnapshotResponse;
import com.nexus.backend.review.dto.ReviewHistoryItemResponse;
import com.nexus.backend.review.dto.ReviewHistoryListResponse;
import com.nexus.backend.review.dto.ReviewQueueListResponse;
import com.nexus.backend.review.dto.ReviewQueueTaskResponse;
import com.nexus.backend.review.dto.ReviewRequestDetailResponse;
import com.nexus.backend.review.dto.ReviewRequestSummaryResponse;
import com.nexus.backend.review.dto.ReviewSellerResponse;
import com.nexus.backend.review.dto.ReviewTaskViewResponse;
import com.nexus.backend.review.dto.SubmissionRoundResponse;
import com.nexus.backend.review.repository.StaffReviewRepository;
import com.nexus.backend.review.repository.StaffReviewRepository.HistoryRow;
import com.nexus.backend.review.repository.StaffReviewRepository.ProductRow;
import com.nexus.backend.review.repository.StaffReviewRepository.QueueRow;
import com.nexus.backend.review.repository.StaffReviewRepository.SellerRow;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.repository.StaffTaskRepository;
import com.nexus.backend.task.service.StaffTaskService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Phần đọc của API kiểm duyệt sản phẩm (S-05): hàng đợi REVIEW và chi tiết hồ sơ.
 * Một hồ sơ (request) = một task REVIEW: request_id = "REV-" + task_id. Task PRODUCT_REVIEW là hồ sơ CREATE
 * (seller nộp sản phẩm), task PRODUCT_REVISION_REVIEW là hồ sơ EDIT (bản sửa của sản phẩm đã duyệt).
 * Nhận task dùng POST /staff/tasks/{taskId}/claim của S-03.
 */
@Service
public class StaffReviewService {

    public static final String REQUEST_PREFIX = "REV";
    static final String QUEUE = TaskTypes.REVIEW;
    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;
    static final int MAX_KEYWORD = 100;
    private static final Pattern ID_KEYWORD = Pattern.compile("(?i)^(REV|TSK)-?\\d{1,18}$");
    private static final String NOT_FOUND = "Review request not found";

    private final StaffReviewRepository reviewRepository;
    private final StaffTaskRepository taskRepository;
    private final ObjectMapper json;

    public StaffReviewService(StaffReviewRepository reviewRepository, StaffTaskRepository taskRepository,
                              ObjectMapper json) {
        this.reviewRepository = reviewRepository;
        this.taskRepository = taskRepository;
        this.json = json;
    }

    /** Phạm vi luôn cá nhân, kể cả Admin/ALL; kiểm tra lại quyền REVIEW để token cũ không giữ quyền đã bị thu hồi. */
    @Transactional(readOnly = true)
    public ReviewHistoryListResponse listHistory(Long viewerId, boolean adminScope, OffsetDateTime decidedFrom,
            OffsetDateTime decidedTo, String keyword, String result, String requestType, String inventoryType,
            Integer page, Integer size) {
        if (!adminScope && !taskRepository.queuesWithGroupPermission(viewerId, "PRODUCT.REVIEW").contains(QUEUE)) {
            throw new ApiException(HttpStatus.FORBIDDEN, StaffTaskService.WRONG_GROUP);
        }
        int p = page == null ? 1 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 1 || s < 1 || s > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        if (decidedFrom != null && decidedTo != null && !decidedFrom.isBefore(decidedTo)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "decided_from must be before decided_to");
        }
        String decision = historyFilter(result, "result", "APPROVED", "REJECTED");
        String type = historyFilter(requestType, "request_type", "CREATE", "EDIT");
        String channel = historyFilter(inventoryType, "inventory_type", "DIRECT_SALE", "CONSIGNMENT");
        String kw = blankToNull(keyword);
        if (kw != null && kw.length() > MAX_KEYWORD) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "keyword is too long");
        }
        Long taskId = null;
        Long sellerId = null;
        String text = null;
        if (kw != null) {
            if (ID_KEYWORD.matcher(kw).matches()) {
                taskId = Long.parseLong(kw.replaceAll("(?i)^(REV|TSK)-?", ""));
            } else if (kw.matches("(?i)^(USR-)?[0-9]{1,18}$")) {
                sellerId = PublicId.parse(PublicId.USER, kw);
            } else {
                text = "%" + escapeLike(kw) + "%";
            }
        }
        var rows = reviewRepository.searchHistory(viewerId, decidedFrom, decidedTo, decision, type, channel,
                taskId, text, sellerId, s, (long) (p - 1) * s);
        long total = reviewRepository.countHistory(viewerId, decidedFrom, decidedTo, decision, type, channel,
                taskId, text, sellerId);
        return new ReviewHistoryListResponse(rows.stream().map(this::toHistoryItem).toList(),
                PaginationResponse.of(p, s, total));
    }

    private ReviewHistoryItemResponse toHistoryItem(StaffReviewRepository.HistoryItemRow row) {
        List<String> changes = row.changedFieldsJson() == null ? List.of()
                : Arrays.asList(json.readValue(row.changedFieldsJson(), String[].class));
        return new ReviewHistoryItemResponse(requestId(row.taskId()), StaffTaskService.publicId(row.taskId()),
                PublicId.format(PublicId.PRODUCT, row.productId()), row.productName(),
                blankToNull(row.productBrand()) == null ? row.categoryName() : row.productBrand(), row.coverUrl(),
                row.revisionId() == null ? "CREATE" : "EDIT",
                row.salesChannel() == null ? "DIRECT_SALE" : row.salesChannel(), changes, row.sellerId(),
                row.sellerName(), row.decision(), "REJECTED".equals(row.decision()) ? row.reason() : null,
                row.decidedAt());
    }

    private static String historyFilter(String value, String field, String... allowed) {
        String normalized = blankToNull(value);
        if (normalized == null) return null;
        normalized = normalized.toUpperCase(Locale.ROOT);
        if (!Arrays.asList(allowed).contains(normalized)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid " + field);
        }
        return normalized;
    }

    // ------------------------------------------------------------------ hàng đợi

    /**
     * GET /staff/queues/REVIEW/tasks. OPEN: mọi hồ sơ chờ nhận của hàng REVIEW; IN_PROGRESS: hồ sơ do chính mình đang giữ
     * (Admin, phạm vi ALL, thấy tất cả). Cũ nhất trước (FIFO, BR-TASK-04). Staff không thuộc nhóm REVIEW -> 403.
     */
    @Transactional(readOnly = true)
    public ReviewQueueListResponse listQueue(Long viewerId, boolean allScope, String status, String keyword,
                                             String inventoryType, String requestType, Integer page, Integer size) {
        String st = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!st.equals("OPEN") && !st.equals("IN_PROGRESS")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid status");
        }
        String channel = blankToNull(inventoryType) == null ? null : inventoryType.trim().toUpperCase(Locale.ROOT);
        if (channel != null && !channel.equals("DIRECT_SALE") && !channel.equals("CONSIGNMENT")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid inventory_type");
        }
        String taskType = null;
        if (blankToNull(requestType) != null) {
            taskType = switch (requestType.trim().toUpperCase(Locale.ROOT)) {
                case "CREATE" -> TaskTypes.PRODUCT_REVIEW;
                case "EDIT" -> TaskTypes.PRODUCT_REVISION_REVIEW;
                default -> throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid request_type");
            };
        }
        int p = page == null ? 1 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 1 || s < 1 || s > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        String kw = blankToNull(keyword);
        if (kw != null && kw.length() > MAX_KEYWORD) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "keyword is too long");
        }
        requireReviewAccess(viewerId, allScope);

        Long taskIdKeyword = null;
        String nameKeyword = null;
        if (kw != null) {
            if (ID_KEYWORD.matcher(kw).matches()) {
                taskIdKeyword = Long.parseLong(kw.replaceAll("(?i)^(REV|TSK)-?", ""));
            } else {
                nameKeyword = "%" + escapeLike(kw) + "%";
            }
        }
        Long assignee = !allScope && st.equals("IN_PROGRESS") ? viewerId : null;
        List<QueueRow> rows = reviewRepository.searchQueue(st, taskIdKeyword, nameKeyword, channel, taskType,
                assignee, s, (long) (p - 1) * s);
        long total = reviewRepository.countQueue(st, taskIdKeyword, nameKeyword, channel, taskType, assignee);
        return new ReviewQueueListResponse(rows.stream().map(this::toQueueTask).toList(),
                PaginationResponse.of(p, s, total));
    }

    private ReviewQueueTaskResponse toQueueTask(QueueRow row) {
        return new ReviewQueueTaskResponse(StaffTaskService.publicId(row.taskId()), row.taskType(),
                requestId(row.taskId()), QUEUE, row.status(), row.assigneeId(), row.assigneeName(), row.claimedAt(),
                row.leaseExpiresAt(), row.createdAt(), summary(row, (int) row.submissionCount() + 1));
    }

    private ReviewRequestSummaryResponse summary(QueueRow row, int submissionNo) {
        return new ReviewRequestSummaryResponse(requestId(row.taskId()),
                PublicId.format(PublicId.PRODUCT, row.productId()), requestType(row), requestStatus(row), submissionNo,
                row.productName(), row.categoryName(), channelOf(row), row.sellerName(), row.coverUrl(),
                row.createdAt(), row.slaDueAt());
    }

    // ------------------------------------------------------------------ chi tiết hồ sơ

    @Transactional(readOnly = true)
    public QueueRow request(Long viewerId, boolean allScope, String requestId) {
        Long taskId = PublicId.parse(REQUEST_PREFIX, requestId);
        if (taskId == null) {
            taskId = PublicId.parse(StaffTaskService.TASK_PREFIX, requestId);
        }
        if (taskId == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, NOT_FOUND);
        }
        requireReviewAccess(viewerId, allScope);
        QueueRow row = reviewRepository.findQueueRow(taskId);
        // findQueueRow ghép theo ref_id nên phải loại task của hàng khác (vd. phiên đấu giá) cho khỏi trả nhầm
        if (row == null || !(TaskTypes.PRODUCT_REVIEW.equals(row.taskType())
                || TaskTypes.PRODUCT_REVISION_REVIEW.equals(row.taskType()))) {
            throw new ApiException(HttpStatus.NOT_FOUND, NOT_FOUND);
        }
        return row;
    }

    /** GET /staff/review/requests/{requestId}: bản gửi duyệt, bản đang áp dụng (EDIT), người bán, các lượt gửi. */
    @Transactional(readOnly = true)
    public ReviewRequestDetailResponse detail(Long viewerId, boolean allScope, String requestId) {
        QueueRow row = request(viewerId, allScope, requestId);
        Long taskId = row.taskId();
        boolean edit = TaskTypes.PRODUCT_REVISION_REVIEW.equals(row.taskType());
        ProductRow live = reviewRepository.productRow(row.productId());
        List<String> images = reviewRepository.imagesOf(row.productId());
        ProductSnapshotResponse liveSnapshot = live == null ? null : new ProductSnapshotResponse(live.name(),
                live.categoryName(), live.brand(), live.serial(), live.quantity(), live.condition(),
                live.description(), images, live.price(),live.shippingWeightGrams(),live.shippingLengthCm(),live.shippingWidthCm(),live.shippingHeightCm());

        ProductSnapshotResponse proposed = liveSnapshot;
        ProductSnapshotResponse current = null;
        List<String> changed = List.of();
        if (edit) {
            Map<?, ?> payload = readPayload(reviewRepository.revisionPayload(row.refId()));
            // v0.8 BR-MOD-04: bản sửa chỉ chứa nội dung; giá và số lượng đã áp dụng ngay nên lấy giá trị đang bán.
            // Bản sửa cũ (trước v0.8) còn giá/số lượng thì vẫn hiện như trước.
            List<String> proposedImages = payload.get("imageUrls") instanceof List<?> urls
                    ? urls.stream().map(String::valueOf).toList() : images;
            proposed = new ProductSnapshotResponse(text(payload, "productName"), row.categoryName(),
                    text(payload, "productBranch"), text(payload, "serialNumber"),
                    payload.containsKey("totalQuantity") || live == null ? number(payload, "totalQuantity").intValue() : live.quantity(),
                    text(payload, "productCondition"), text(payload, "description"), proposedImages,
                    payload.containsKey("price") || live == null ? number(payload, "price") : live.price(),
                    parcelValue(payload,"shippingWeightGrams",live==null?null:live.shippingWeightGrams()),
                    parcelValue(payload,"shippingLengthCm",live==null?null:live.shippingLengthCm()),
                    parcelValue(payload,"shippingWidthCm",live==null?null:live.shippingWidthCm()),
                    parcelValue(payload,"shippingHeightCm",live==null?null:live.shippingHeightCm()));
            current = liveSnapshot;
            changed = changedFields(current, proposed);
        }

        List<HistoryRow> rounds = reviewRepository.roundsOf(row.productId());
        List<SubmissionRoundResponse> history = new ArrayList<>();
        HistoryRow decision = null;
        int thisRound = rounds.size() + 1;
        for (int i = 0; i < rounds.size(); i++) {
            HistoryRow h = rounds.get(i);
            history.add(new SubmissionRoundResponse(i + 1, h.submittedAt(), h.decision(), h.decidedAt(),
                    h.reviewerName(), h.reason()));
            if (taskId.equals(h.taskId())) {
                decision = h;
                thisRound = i + 1;
            }
        }
        if (decision == null && ("OPEN".equals(row.status()) || "IN_PROGRESS".equals(row.status()))) {
            history.add(new SubmissionRoundResponse(rounds.size() + 1, row.createdAt(), "PENDING", null, null, null));
        }

        SellerRow sellerRow = row.sellerId() == null ? null : reviewRepository.sellerStats(row.sellerId());
        ReviewSellerResponse seller = sellerRow == null ? null : new ReviewSellerResponse(row.sellerId(),
                sellerRow.name(), sellerRow.reputationScore(), sellerRow.approvedProducts());
        ReviewTaskViewResponse task = new ReviewTaskViewResponse(StaffTaskService.publicId(row.taskId()),
                row.taskType(), requestId(row.taskId()), QUEUE, row.status(), row.assigneeId(), row.assigneeName(),
                row.claimedAt(), row.leaseExpiresAt(), row.createdAt());

        ReviewRequestSummaryResponse s = summary(row, thisRound);
        return new ReviewRequestDetailResponse(s.requestId(), s.productId(), s.type(), s.status(), s.submissionNo(),
                s.productName(), s.category(), s.inventoryType(), s.sellerName(), s.coverUrl(), s.submittedAt(),
                s.slaDueAt(), proposed, current, changed, List.of(),
                decision != null && "REJECTED".equals(decision.decision()) ? decision.reason() : null,
                decision == null ? null : decision.decidedAt(), seller, history, task);
    }

    // ------------------------------------------------------------------ helpers

    /** Staff phải thuộc nhóm có TASK.VIEW của hàng REVIEW; Admin (phạm vi ALL) xem được mọi hàng. */
    private void requireReviewAccess(Long viewerId, boolean allScope) {
        if (!allScope && !taskRepository.queuesWithGroupPermission(viewerId, StaffTaskService.PERMISSION_VIEW)
                .contains(QUEUE)) {
            throw new ApiException(HttpStatus.FORBIDDEN, StaffTaskService.WRONG_GROUP);
        }
    }

    public static String requestId(Long taskId) {
        return PublicId.format(REQUEST_PREFIX, taskId);
    }

    private static String requestType(QueueRow row) {
        return TaskTypes.PRODUCT_REVISION_REVIEW.equals(row.taskType()) ? "EDIT" : "CREATE";
    }

    /** Trạng thái hồ sơ theo task: OPEN chờ nhận, IN_PROGRESS đang xử lý, DONE theo kết quả đã quyết định. */
    private static String requestStatus(QueueRow row) {
        return switch (row.status()) {
            case "IN_PROGRESS" -> "IN_REVIEW";
            case "DONE" -> row.result() != null && row.result().toUpperCase(Locale.ROOT).contains("REJECT")
                    ? "REJECTED" : "APPROVED";
            default -> "PENDING_REVIEW";
        };
    }

    /** Sản phẩm cũ chưa có kênh coi là Kho Bày Bán (khớp với phía Seller). */
    private static String channelOf(QueueRow row) {
        return row.salesChannel() == null ? "DIRECT_SALE" : row.salesChannel();
    }

    private static Integer parcelValue(Map<?,?> payload,String key,Integer fallback) {
        return payload.get(key) instanceof Number n ? Integer.valueOf(n.intValue()) : fallback; // không unbox fallback null (NPE)
    }

    private static List<String> changedFields(ProductSnapshotResponse live, ProductSnapshotResponse proposed) {
        List<String> changed = new ArrayList<>();
        if (!Objects.equals(live.shippingWeightGrams(),proposed.shippingWeightGrams())) changed.add("shipping_weight_grams");
        if (!Objects.equals(live.shippingLengthCm(),proposed.shippingLengthCm())) changed.add("shipping_length_cm");
        if (!Objects.equals(live.shippingWidthCm(),proposed.shippingWidthCm())) changed.add("shipping_width_cm");
        if (!Objects.equals(live.shippingHeightCm(),proposed.shippingHeightCm())) changed.add("shipping_height_cm");
        if (!Objects.equals(live.name(), proposed.name())) changed.add("name");
        if (!Objects.equals(live.category(), proposed.category())) changed.add("category");
        if (!Objects.equals(live.brand(), proposed.brand())) changed.add("brand");
        if (!Objects.equals(live.serial(), proposed.serial())) changed.add("serial");
        if (live.quantity() != proposed.quantity()) changed.add("quantity");
        if (!Objects.equals(live.condition(), proposed.condition())) changed.add("condition");
        if (!Objects.equals(live.description(), proposed.description())) changed.add("description");
        if (!Objects.equals(live.imageUrls(), proposed.imageUrls())) changed.add("images");
        if (live.price() == null ? proposed.price() != null
                : proposed.price() == null || live.price().compareTo(proposed.price()) != 0) changed.add("price");
        return changed;
    }

    private Map<?, ?> readPayload(String payload) {
        if (payload == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, NOT_FOUND);
        }
        return json.readValue(payload, Map.class);
    }

    private static String text(Map<?, ?> payload, String key) {
        Object value = payload.get(key);
        return value == null ? null : String.valueOf(value);
    }

    private static BigDecimal number(Map<?, ?> payload, String key) {
        Object value = payload.get(key);
        return value == null ? BigDecimal.ZERO : new BigDecimal(String.valueOf(value));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
