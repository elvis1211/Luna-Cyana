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
}
