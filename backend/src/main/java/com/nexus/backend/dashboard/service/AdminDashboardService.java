package com.nexus.backend.dashboard.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.Auctions;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.Kpi;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.PaymentMethodRow;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.TrackedShipment;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.TrendPoint;
import com.nexus.backend.dashboard.dto.AdminDashboardResponse.Users;
import com.nexus.backend.dashboard.repository.AdminDashboardRepository;
import com.nexus.backend.dashboard.repository.AdminDashboardRepository.ClosedStats;
import com.nexus.backend.dashboard.repository.AdminDashboardRepository.DayTotal;
import com.nexus.backend.dashboard.repository.AdminDashboardRepository.ShipmentRow;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Tổng hợp Admin Dashboard từ dữ liệu sẵn có. Số Nexus chưa ghi nhận trả null, không ước lượng. */
@Service
public class AdminDashboardService {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter LABEL = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);
    private static final int TRACKED_LIMIT = 20;

    private final AdminDashboardRepository repository;

    public AdminDashboardService(AdminDashboardRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public AdminDashboardResponse get(String period) {
        return build(period, LocalDate.now(ZONE));
    }

    AdminDashboardResponse build(String period, LocalDate today) {
        int length = periodLength(period, today);
        int bucket = "90D".equals(period) ? 7 : "YTD".equals(period) ? 14 : 1;
        LocalDate start = today.minusDays(length - 1L);
        LocalDate previousStart = start.minusDays(length);
        OffsetDateTime from = startOf(start);
        OffsetDateTime to = startOf(today.plusDays(1));
        OffsetDateTime previousFrom = startOf(previousStart);

        Map<LocalDate, DayTotal> days = new HashMap<>();
        for (DayTotal day : repository.dailyTotals(previousFrom, to)) {
            days.put(day.day(), day);
        }
        ClosedStats closed = repository.closedStats(from, to);
        ClosedStats previousClosed = repository.closedStats(previousFrom, from);

        Function<DayTotal, BigDecimal> gmv = DayTotal::gmv;
        Function<DayTotal, BigDecimal> shipping = DayTotal::shippingRevenue;
        List<Kpi> kpis = List.of(
                measured("gmv", "Gross merchandise value", "Hammer value of every paid order.", true,
                        days, start, previousStart, length, bucket, gmv),
                untracked("net_revenue", "Net platform revenue", "Commission plus shipping margin, less payment processing fees.", "vnd", true),
                untracked("take_rate", "Effective take rate", "Net platform revenue as a share of GMV.", "percent", true),
                measured("shipping_revenue", "Shipping revenue", "Delivery fees charged to buyers.", true,
                        days, start, previousStart, length, bucket, shipping),
                untracked("return_rate", "Return rate", "Returned orders as a share of all orders.", "percent", false),
                untracked("processing_fees", "Payment processing fees", "VNPay and wallet costs paid by the platform.", "vnd", false));

        return new AdminDashboardResponse(
                period,
                "YTD".equals(period) ? "prior period" : "previous " + length + " days",
                kpis,
                null, null, null, null,
                paymentMethods(from, to),
                null, null,
                shipmentStatus(repository.shipmentCounts(from, to)),
                trackedShipments(from, to, today),
                null,
                new Auctions(
                        repository.liveAuctions(),
                        closed.closed(),
                        ratio(closed.sold(), closed.closed()),
                        ratio(closed.bids(), closed.closed()),
                        ratio(previousClosed.sold(), previousClosed.closed())),
                new Users(
                        repository.newBidders(from, to),
                        repository.newSellers(from, to),
                        repository.activeBidders(from, to),
                        repository.activeBidders(previousFrom, from)));
    }

    private int periodLength(String period, LocalDate today) {
        return switch (period) {
            case "7D" -> 7;
            case "30D" -> 30;
            case "90D" -> 90;
            case "YTD" -> today.getDayOfYear();
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid period (expected 7D, 30D, 90D or YTD)");
        };
    }

    private static OffsetDateTime startOf(LocalDate day) {
        return day.atStartOfDay(ZONE).toOffsetDateTime();
    }

    private static Kpi untracked(String id, String label, String definition, String unit, boolean upIsGood) {
        return new Kpi(id, label, definition, unit, null, null, upIsGood, List.of());
    }

    private static Kpi measured(String id, String label, String definition, boolean upIsGood, Map<LocalDate, DayTotal> days,
                                LocalDate start, LocalDate previousStart, int length, int bucket, Function<DayTotal, BigDecimal> pick) {
        return new Kpi(id, label, definition, "vnd",
                sum(days, start, length, pick),
                sum(days, previousStart, length, pick),
                upIsGood,
                trend(days, start, previousStart, length, bucket, pick));
    }

    /** Chia nhóm tính từ cuối kỳ để điểm cuối luôn là ngày mới nhất; nhóm đầu có thể ngắn hơn. */
    static List<TrendPoint> trend(Map<LocalDate, DayTotal> days, LocalDate start, LocalDate previousStart, int length, int bucket,
                                  Function<DayTotal, BigDecimal> pick) {
        List<TrendPoint> points = new ArrayList<>();
        for (int end = length; end > 0; end -= bucket) {
            int groupStart = Math.max(0, end - bucket);
            int size = end - groupStart;
            points.addFirst(new TrendPoint(
                    start.plusDays(end - 1L).format(LABEL),
                    sum(days, start.plusDays(groupStart), size, pick),
                    sum(days, previousStart.plusDays(groupStart), size, pick)));
        }
        return points;
    }

    private static BigDecimal sum(Map<LocalDate, DayTotal> days, LocalDate first, int count, Function<DayTotal, BigDecimal> pick) {
        BigDecimal total = BigDecimal.ZERO;
        for (int index = 0; index < count; index += 1) {
            DayTotal day = days.get(first.plusDays(index));
            if (day != null) {
                total = total.add(pick.apply(day));
            }
        }
        return total;
    }

    private static Double ratio(long part, long whole) {
        return whole == 0 ? null : (double) part / whole;
    }

    private List<PaymentMethodRow> paymentMethods(OffsetDateTime from, OffsetDateTime to) {
        return repository.paymentStats(from, to).stream()
                .map(stat -> new PaymentMethodRow(stat.method(), stat.finished(), stat.volume(), ratio(stat.succeeded(), stat.finished()), null))
                .toList();
    }

    /** Đổi trạng thái trong DB sang 4 nhóm trên màn hình. CREATED là đã có mã vận đơn nhưng hãng chưa lấy hàng. */
    static String shipmentGroup(String status) {
        return switch (status == null ? "" : status) {
            case "SHIPPED", "IN_TRANSIT" -> "In transit";
            case "DELIVERED" -> "Delivered";
            case "FAILED" -> "Failed";
            default -> "Pending";
        };
    }

    private static Map<String, Long> shipmentStatus(Map<String, Long> counts) {
        Map<String, Long> groups = new LinkedHashMap<>();
        for (String group : List.of("Pending", "In transit", "Delivered", "Failed")) {
            groups.put(group, 0L);
        }
        counts.forEach((status, count) -> groups.merge(shipmentGroup(status), count, Long::sum));
        return groups;
    }

    private List<TrackedShipment> trackedShipments(OffsetDateTime from, OffsetDateTime to, LocalDate today) {
        return repository.recentShipments(from, to, TRACKED_LIMIT).stream().map(row -> tracked(row, today)).toList();
    }

    private static TrackedShipment tracked(ShipmentRow row, LocalDate today) {
        String group = shipmentGroup(row.status());
        boolean open = "Pending".equals(group) || "In transit".equals(group);
        long late = open && row.estimatedDelivery() != null
                ? Math.max(0, ChronoUnit.DAYS.between(row.estimatedDelivery(), today))
                : 0;
        return new TrackedShipment("SHP-" + row.id(), row.trackingNumber(), row.lot(), row.carrier(), group, row.destination(), late);
    }
}
