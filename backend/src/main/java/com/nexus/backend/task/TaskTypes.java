package com.nexus.backend.task;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Hàng đợi và loại task hợp lệ (S-03, SCRUM-515). Hàng đợi = mã nhóm Staff (identity.staff_group).
 * task_type không có CHECK trong DB: thêm loại mới chỉ cần thêm vào đây, không cần migration.
 */
public final class TaskTypes {

    public static final String SUPPORT = "SUPPORT";
    public static final String REVIEW = "REVIEW";
    public static final String AUCTION = "AUCTION";
    public static final String OPERATIONS = "OPERATIONS";
    public static final String FINANCE = "FINANCE";

    public static final String PRODUCT_REVIEW = "PRODUCT_REVIEW";
    public static final String PRODUCT_REVISION_REVIEW = "PRODUCT_REVISION_REVIEW";
    // Các loại dưới đây chỉ là task mẫu trong sprint 4.
    public static final String AUCTION_REVIEW = "AUCTION_REVIEW";
    public static final String CONSIGNMENT_REQUEST = "CONSIGNMENT_REQUEST";
    public static final String INBOUND_RECEIVE = "INBOUND_RECEIVE";
    public static final String OUTBOUND_DISPATCH = "OUTBOUND_DISPATCH";
    public static final String SUPPORT_REQUEST = "SUPPORT_REQUEST";
    public static final String PAYOUT_APPROVAL = "PAYOUT_APPROVAL";
    public static final String REFUND_APPROVAL = "REFUND_APPROVAL";
    public static final String RETURN_REVIEW = "RETURN_REVIEW";
    public static final String GHN_CLAIM_REVIEW = "GHN_CLAIM_REVIEW";
    /** Khiếu nại điểm uy tín: SUPPORT đề xuất, ADMIN duyệt (BR-REP-03 v0.8) */
    public static final String REPUTATION_APPEAL = "REPUTATION_APPEAL";
    /** Đơn Mua trên sàn: GHN 4 ngày chưa lấy hàng, OPERATIONS xử lý (BR-SHIP-01 v0.8) */
    public static final String ORDER_PICKUP_DELAY = "ORDER_PICKUP_DELAY";
    /** Seller huỷ ở giờ 24-48 kèm lý do bất khả kháng: SUPPORT xác minh trước khi trừ điểm (BR-SEL-01 v0.8) */
    public static final String ORDER_CANCEL_REVIEW = "ORDER_CANCEL_REVIEW";
    /** Auction kiểm tra hàng Premium sau khi Operations nhận hàng, trong 1 ngày làm việc (BR-APP-01 v0.8) */
    public static final String PREMIUM_CHECK = "PREMIUM_CHECK";
    /** Sau UNSOLD / Winner bùng: Auction hỏi Seller có tái đấu giá không (BR-CON-03 v0.8) */
    public static final String RELIST_INQUIRY = "RELIST_INQUIRY";
    /** Operations trả hàng Premium về Seller (rút sau khi tới kho, bị từ chối, không tái đấu giá) */
    public static final String CONSIGNMENT_RETURN = "CONSIGNMENT_RETURN";

    private static final Map<String, String> QUEUE_BY_TYPE = new LinkedHashMap<>();

    static {
        QUEUE_BY_TYPE.put(PRODUCT_REVIEW, REVIEW);
        QUEUE_BY_TYPE.put(PRODUCT_REVISION_REVIEW, REVIEW);
        QUEUE_BY_TYPE.put(AUCTION_REVIEW, AUCTION);
        QUEUE_BY_TYPE.put(CONSIGNMENT_REQUEST, AUCTION);
        QUEUE_BY_TYPE.put(INBOUND_RECEIVE, OPERATIONS);
        QUEUE_BY_TYPE.put(OUTBOUND_DISPATCH, OPERATIONS);
        QUEUE_BY_TYPE.put(SUPPORT_REQUEST, SUPPORT);
        QUEUE_BY_TYPE.put(PAYOUT_APPROVAL, FINANCE);
        QUEUE_BY_TYPE.put(REFUND_APPROVAL, FINANCE);
        QUEUE_BY_TYPE.put(RETURN_REVIEW, SUPPORT);
        QUEUE_BY_TYPE.put(GHN_CLAIM_REVIEW, SUPPORT);
        QUEUE_BY_TYPE.put(REPUTATION_APPEAL, SUPPORT);
        QUEUE_BY_TYPE.put(ORDER_PICKUP_DELAY, OPERATIONS);
        QUEUE_BY_TYPE.put(ORDER_CANCEL_REVIEW, SUPPORT);
        QUEUE_BY_TYPE.put(PREMIUM_CHECK, AUCTION);
        QUEUE_BY_TYPE.put(RELIST_INQUIRY, AUCTION);
        QUEUE_BY_TYPE.put(CONSIGNMENT_RETURN, OPERATIONS);
    }

    public static final List<String> QUEUES = List.of(SUPPORT, REVIEW, AUCTION, OPERATIONS, FINANCE);

    private TaskTypes() {
    }

    public static boolean isQueue(String queue) {
        return queue != null && QUEUES.contains(queue);
    }

    /** Hàng đợi của loại task; null nếu loại không hợp lệ. */
    public static String queueOf(String taskType) {
        return taskType == null ? null : QUEUE_BY_TYPE.get(taskType);
    }

    public static Set<String> types() {
        return QUEUE_BY_TYPE.keySet();
    }

    /** Tên tiếng Việt của hàng đợi (nhóm Staff), dùng trong nội dung thông báo; khớp GROUP_META ở frontend */
    public static final Map<String, String> QUEUE_LABEL = Map.of(
            SUPPORT, "Chăm sóc khách hàng",
            REVIEW, "Kiểm duyệt",
            AUCTION, "Đấu giá",
            OPERATIONS, "Kho & Vận hành",
            FINANCE, "Tài chính");

    /** Tên tiếng Việt của loại task, dùng trong nội dung thông báo; khớp TASK_TYPE_LABEL ở frontend */
    public static final Map<String, String> TYPE_LABEL = Map.ofEntries(
            Map.entry(PRODUCT_REVIEW, "Duyệt sản phẩm mới"),
            Map.entry(PRODUCT_REVISION_REVIEW, "Duyệt bản chỉnh sửa"),
            Map.entry(AUCTION_REVIEW, "Duyệt phiên đấu giá"),
            Map.entry(CONSIGNMENT_REQUEST, "Yêu cầu ký gửi"),
            Map.entry(INBOUND_RECEIVE, "Nhận hàng nhập kho"),
            Map.entry(OUTBOUND_DISPATCH, "Xuất kho & bàn giao"),
            Map.entry(SUPPORT_REQUEST, "Yêu cầu hỗ trợ"),
            Map.entry(PAYOUT_APPROVAL, "Duyệt giải ngân"),
            Map.entry(REFUND_APPROVAL, "Hoàn tiền khiếu nại"),
            Map.entry(RETURN_REVIEW, "Xem xét hàng trả"),
            Map.entry(GHN_CLAIM_REVIEW, "Khiếu nại GHN"),
            Map.entry(REPUTATION_APPEAL, "Khiếu nại điểm uy tín"),
            Map.entry(ORDER_PICKUP_DELAY, "GHN chưa lấy hàng"),
            Map.entry(ORDER_CANCEL_REVIEW, "Xét lý do huỷ đơn"),
            Map.entry(PREMIUM_CHECK, "Kiểm tra hàng Premium"),
            Map.entry(RELIST_INQUIRY, "Hỏi đấu giá lại"),
            Map.entry(CONSIGNMENT_RETURN, "Trả hàng ký gửi"));

    /**
     * Biểu thức SQL đổi mã (cột column) sang nhãn tiếng Việt theo labels; mã chưa có nhãn ra fallback.
     * Chỉ dùng với hằng số trong lớp này (không phải dữ liệu người dùng).
     */
    public static String sqlLabel(String column, Map<String, String> labels, String fallback) {
        StringBuilder sql = new StringBuilder("case ").append(column);
        labels.forEach((code, label) -> sql.append(" when '").append(code.replace("'", "''")).append("' then '").append(label.replace("'", "''")).append("'"));
        return sql.append(" else '").append(fallback.replace("'", "''")).append("' end").toString();
    }
}
