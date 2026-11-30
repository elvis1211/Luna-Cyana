package com.nexus.backend.task.service;

import com.nexus.backend.audit.AuditAction;
import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.task.TaskTypes;
import com.nexus.backend.task.config.TaskLeaseProperties;
import com.nexus.backend.task.entity.StaffTask;
import com.nexus.backend.task.repository.StaffTaskRepository;
import com.nexus.backend.task.repository.StaffTaskRepository.ExpiredLease;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Hàng đợi task của Staff ops.staff_task (S-03, SCRUM-515, BR-TASK-01, BR-TASK-05). Chủ file: S-03.
 * <p>
 * CHỮ KÝ ĐÃ CHỐT (ticket khác gọi, không đổi): {@link #open}, {@link #requireLease}, {@link #releaseByAssignee}.
 * <ul>
 *   <li>Staff nhận task của hàng thuộc nhóm mình (đọc nhóm từ DB, không từ token); Admin không được claim.</li>
 *   <li>Không giới hạn số task đang giữ.</li>
 *   <li>Lease chỉ cho hàng có cấu hình app.task.lease.&lt;QUEUE&gt; (REVIEW=2h), tính từ lúc claim.</li>
 * </ul>
 */
@Service
public class StaffTaskService {

    /** Tiền tố mã công khai của task, vd TSK-007. */
    public static final String TASK_PREFIX = "TSK";
    public static final String AUDIT_TARGET_TYPE = "TASK";

    static final String PERMISSION_CLAIM = "TASK.CLAIM";
    public static final String PERMISSION_VIEW = "TASK.VIEW";
    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;
    static final String ADMIN_ROLE = "ADMIN";

    public static final String LEASE_LOST = "Task is not assigned to you or the lease has expired";
    public static final String NOT_OPEN = "Task is no longer open";
    public static final String QUEUE_EMPTY = "Queue is empty";
    public static final String TASK_NOT_FOUND = "Task not found";
    public static final String WRONG_GROUP = "Task queue is not in your staff groups";
    public static final String ADMIN_CANNOT_CLAIM = "Admin cannot claim tasks";
    public static final String NOT_ASSIGNEE = "Task is not assigned to you";
    public static final String INVALID_QUEUE = "Invalid queue";
    public static final String ACCOUNT_LOCKED = "Account locked";
    /** Mã lỗi khi Staff đã giữ đủ số task tối đa (BR-TASK-01) */
    public static final String TASK_LIMIT_REACHED = "TASK_LIMIT_REACHED";
    /** STALE: task đang xử lý cần Admin để mắt (hết lease / im lặng quá app.task.idle-alert-after), lọc trong DB nên không giới hạn trang */
    static final List<String> SCOPES = List.of("UNCLAIMED", "MINE", "COLLEAGUES", "ALL", "STALE");

    /** Số task tối đa TaskLeaseScheduler trả về OPEN trong một lượt. */
    static final int LEASE_BATCH_SIZE = 100;

    private final StaffTaskRepository repository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final TaskLeaseProperties leaseProperties;

    /** Transaction riêng để requireLease trả task hết lease về OPEN dù transaction của người gọi rollback do 409. */
    private final TransactionTemplate newTransaction;

    public StaffTaskService(StaffTaskRepository repository, UserRepository userRepository, AuditService auditService,
                            TaskLeaseProperties leaseProperties, PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.leaseProperties = leaseProperties;
        this.newTransaction = new TransactionTemplate(transactionManager);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    // ------------------------------------------------------------------ chữ ký đã chốt

    /**
     * Mở task OPEN cho đối tượng refType/refId (S-04b gọi khi seller gửi sản phẩm). Hàng đợi suy ra từ taskType.
     * Đã có task OPEN/IN_PROGRESS cùng (taskType, refId) thì không tạo thêm và trả task đó.
     * Task mới không có lease_expires_at và sla_due_at (AC-05).
     *
     * @param taskType hằng trong {@link TaskTypes}, vd {@link TaskTypes#PRODUCT_REVIEW}
     * @param refType  loại đối tượng, vd "PRODUCT"
     * @param refId    id (BIGINT) của đối tượng
     * @throws IllegalArgumentException taskType không hợp lệ hoặc thiếu tham số (lỗi lập trình của nơi gọi)
     */
    @Transactional
    public StaffTask open(String taskType, String refType, Long refId) {
        String queue = TaskTypes.queueOf(taskType);
        if (queue == null) {
            throw new IllegalArgumentException("Unknown task type: " + taskType);
        }
        if (refType == null || refType.isBlank() || refId == null) {
            throw new IllegalArgumentException("refType and refId are required");
        }
        return repository.insertOpenOrGetActive(queue, taskType, refType.trim(), refId, now());
    }

    /**
     * Gọi ĐẦU TIÊN trong mọi API quyết định (duyệt/từ chối...) của task. Khoá dòng task tới hết transaction
     * của người gọi để lease không bị scheduler thu hồi giữa chừng.
     * Hàng không có lease: chỉ kiểm tra đúng người đang giữ task.
     *
     * @return task đang IN_PROGRESS của userId, lease (nếu có) còn hạn
     * @throws ApiException 404 nếu không có task; 409 {@value #LEASE_LOST} nếu không phải người giữ,
     *                      task không còn IN_PROGRESS hoặc lease đã hết
     */
    @Transactional
    public StaffTask requireLease(Long taskId, Long userId) {
        StaffTask task = repository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, TASK_NOT_FOUND));
        if (leaseExpired(task, now())) {
            // Wait until this transaction releases the task lock. A REQUIRES_NEW update here would
            // skip our own locked row; reopening in this transaction would be undone by the 409.
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    newTransaction.executeWithoutResult(s -> reopenExpiredLeases(taskId));
                }
            });
            throw new ApiException(HttpStatus.CONFLICT, LEASE_LOST);
        }
        if (!holdsValidLease(task, userId, now())) {
            throw new ApiException(HttpStatus.CONFLICT, LEASE_LOST);
        }
        // Mọi API nghiệp vụ đều qua đây trước khi quyết định: coi là một lần thao tác của người giữ (BR-TASK-02)
        repository.touch(taskId);
        return task;
    }

    /**
     * BR-TASK-01 v0.8: ở hàng có giới hạn (AUCTION, SUPPORT, FINANCE, OPERATIONS) mỗi Staff giữ tối đa maxHeld task.
     * Gọi sau khi đã khoá dòng tài khoản (rejectLocked / isUserLocked dùng FOR UPDATE) nên hai lần nhận song song
     * của cùng một người được xếp hàng, không vượt giới hạn.
     */
    private void requireCapacity(Long userId, String queue) {
        if (!leaseProperties.isLimited(queue)) {
            return;
        }
        int held = repository.countHeldLimited(userId, leaseProperties.getUnlimitedQueues());
        if (held >= leaseProperties.getMaxHeld()) {
            throw new com.nexus.backend.common.exception.CodedApiException(HttpStatus.CONFLICT, TASK_LIMIT_REACHED,
                    "You already hold " + held + " tasks; finish or release one before taking another",
                    Map.of("held", held, "max_held", leaseProperties.getMaxHeld()));
        }
    }

    /**
     * Thu hồi về OPEN mọi task IN_PROGRESS đang giao cho assigneeId ở hàng đợi KHÔNG thuộc keepQueues
     * (hàng đợi = mã nhóm Staff). Gọi khi Admin đổi nhóm của Staff, trong transaction của người gọi.
     *
     * @param assigneeId user_id của Staff
     * @param keepQueues mã nhóm Staff vẫn giữ sau khi đổi; task ở các hàng này giữ nguyên
     * @return số task đã thu hồi
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public int releaseByAssignee(Long assigneeId, Collection<String> keepQueues) {
        if (assigneeId == null) {
            throw new IllegalArgumentException("assigneeId is required");
        }
        Collection<String> keep = keepQueues == null ? List.of() : keepQueues;
        List<StaffTaskRepository.ReleasedTask> released = repository.reopenByAssigneeOutside(assigneeId, keep);
        Long actorId = currentUserIdOr(assigneeId);
        for (StaffTaskRepository.ReleasedTask r : released) {
            String reason = keep.isEmpty()
                    ? "Staff lost access to all task queues"
                    : "Staff groups changed: no longer in queue " + r.queue();
            Map<String, Object> before = new LinkedHashMap<>();
            before.put("status", StaffTask.IN_PROGRESS);
            before.put("assignee_id", PublicId.format(PublicId.USER, r.previousAssigneeId()));
            auditService.record(actorId, AuditAction.TASK_RELEASED, AUDIT_TARGET_TYPE, publicId(r.taskId()), reason,
                    null, before, Map.of("status", StaffTask.OPEN, "released_by", "STAFF_ACCESS_CHANGE"));
        }
        return released.size();
    }

    // ------------------------------------------------------------------ Staff

    /**
     * POST /staff/tasks/{taskId}/claim. Một câu UPDATE ... WHERE status='OPEN' nên hai request song song chỉ một
     * thắng (AC-01). Không giới hạn số task đang giữ (AC-04).
     *
     * @throws ApiException 403 Admin hoặc khác nhóm; 404 không có task; 409 task không còn OPEN
     */
    @Transactional
    public StaffTask claim(Long taskId, Long userId) {
        rejectAdmin(userId);
        rejectLocked(userId);
        StaffTask task = repository.findById(taskId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, TASK_NOT_FOUND));
        requireQueueMember(userId, task.queue());
        requireCapacity(userId, task.queue());
        // Task REVIEW hết lease được trả về OPEN ngay để claim được luôn, không chờ scheduler (AC-01)
        reopenExpiredLeases(taskId);
        OffsetDateTime now = now();
        StaffTask claimed = repository.claimIfOpen(taskId, userId, now, leaseExpiry(task.queue(), now))
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, NOT_OPEN));
        auditClaimed(userId, claimed);
        return claimed;
    }

    /**
     * POST /staff/tasks/claim-next. Lấy task OPEN cũ nhất của hàng (FIFO) bằng FOR UPDATE SKIP LOCKED.
     *
     * @throws ApiException 400 queue sai; 403 Admin hoặc khác nhóm; 404 hàng trống
     */
    @Transactional
    public StaffTask claimNext(String queue, Long userId) {
        String q = normalizeQueue(queue);
        rejectAdmin(userId);
        rejectLocked(userId);
        requireQueueMember(userId, q);
        requireCapacity(userId, q);
        reopenAllExpiredLeases();
        OffsetDateTime now = now();
        StaffTask claimed = repository.claimOldestOpen(q, userId, now, leaseExpiry(q, now))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, QUEUE_EMPTY));
        auditClaimed(userId, claimed);
        return claimed;
    }

    /**
     * POST /staff/tasks/{taskId}/release. Người giữ trả task về OPEN.
     *
     * @throws ApiException 403 task đang do người khác giữ; 409 {@value #LEASE_LOST} (lease hết / không còn IN_PROGRESS)
     */
    @Transactional
    public StaffTask release(Long taskId, Long userId) {
        StaffTask current = repository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, TASK_NOT_FOUND));
        if (StaffTask.IN_PROGRESS.equals(current.status()) && current.assigneeId() != null
                && !current.assigneeId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, NOT_ASSIGNEE);
        }
        StaffTask task = requireLease(taskId, userId);
        repository.reopen(taskId, userId);
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("status", task.status());
        before.put("assignee_id", PublicId.format(PublicId.USER, task.assigneeId()));
        auditService.record(userId, AuditAction.TASK_RELEASED, AUDIT_TARGET_TYPE, publicId(taskId),
                "Released by assignee", null, before, Map.of("status", StaffTask.OPEN, "released_by", "ASSIGNEE"));
        return repository.findById(taskId).orElseThrow();
    }

    /**
     * Đóng task DONE sau khi người giữ ra quyết định (S-05 gọi trong transaction của API quyết định,
     * audit nghiệp vụ do API đó ghi).
     *
     * @throws ApiException 409 {@value #LEASE_LOST}
     */
    @Transactional
    public StaffTask complete(Long taskId, Long userId, String result) {
        requireLease(taskId, userId);
        repository.markDone(taskId, userId, result, now());
        return repository.findById(taskId).orElseThrow();
    }

    // ------------------------------------------------------------------ xem (AC-06, AC-07)

    /**
     * GET /staff/tasks. allScope (TASK.VIEW:ALL, Admin): toàn hệ thống. Ngược lại: task OPEN của các nhóm có TASK.VIEW
     * và task giao cho mình. Cũ nhất trước. page từ 1, size mặc định 20, tối đa 100.
     * Trước khi đọc, task hết lease được trả về OPEN ngay (AC-01) nên hiện lại trong danh sách mà không chờ scheduler.
     */
    @Transactional
    public StaffTaskPage list(Long viewerId, boolean allScope, String queue, String status, Integer page, Integer size) {
        return list(viewerId, allScope, queue, status, null, page, size);
    }

    /**
     * scope (đặc tả v0.8 mục 3.5): UNCLAIMED "Chưa ai nhận", MINE "Của tôi", COLLEAGUES "Của đồng nghiệp" (chỉ đọc),
     * ALL "Tất cả" task đang mở của nhóm. Không truyền scope thì giữ hành vi cũ (task OPEN của nhóm + task của mình).
     */
    @Transactional
    public StaffTaskPage list(Long viewerId, boolean allScope, String queue, String status, String scope, Integer page, Integer size) {
        String q = normalizeOptionalQueue(queue);
        String st = normalizeStatus(status);
        String sc = scope == null || scope.isBlank() ? null : scope.trim().toUpperCase(java.util.Locale.ROOT);
        if (sc != null && !SCOPES.contains(sc)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid scope");
        }
        // Lọc theo hàng của nhóm khác => 403 (SCRUM-520), kiểm tra trước khi truy vấn. Phạm vi ALL (Admin) xem mọi hàng.
        if (q != null && !allScope && !repository.queuesWithGroupPermission(viewerId, PERMISSION_VIEW).contains(q)) {
            throw new ApiException(HttpStatus.FORBIDDEN, WRONG_GROUP);
        }
        reopenAllExpiredLeases();
        return search(viewerId, allScope, q, st, null, sc, page, size);
    }

    /** Tên người đang giữ và lần thao tác cuối của các task trong trang (một truy vấn cho cả trang) */
    public record TaskExtra(String assigneeName, java.time.OffsetDateTime lastActivityAt) {
    }

    @Transactional(readOnly = true)
    public java.util.Map<Long, TaskExtra> extras(StaffTaskPage page) {
        return repository.extras(page.items().stream().map(StaffTask::taskId).toList());
    }

    /** GET /staff/tasks/mine: task IN_PROGRESS của chính mình, cũ nhất trước (task hết lease không còn ở đây). */
    @Transactional
    public StaffTaskPage mine(Long viewerId, Integer page, Integer size) {
        reopenAllExpiredLeases();
        return search(viewerId, false, null, StaffTask.IN_PROGRESS, viewerId, page, size);
    }

    /** GET /staff/tasks/summary: số task OPEN / IN_PROGRESS / của mình theo từng hàng người gọi được xem. */
    @Transactional
    public List<StaffTaskRepository.QueueCount> summary(Long viewerId, boolean allScope) {
        reopenAllExpiredLeases();
        List<String> queues = allScope ? TaskTypes.QUEUES : repository.queuesWithGroupPermission(viewerId, PERMISSION_VIEW);
        Map<String, StaffTaskRepository.QueueCount> counts = new LinkedHashMap<>();
        for (StaffTaskRepository.QueueCount c : repository.countByQueue(queues, viewerId, leaseProperties.getIdleAlertAfter().toSeconds())) {
            counts.put(c.queue(), c);
        }
        return TaskTypes.QUEUES.stream().filter(queues::contains)
                .map(q -> counts.getOrDefault(q, new StaffTaskRepository.QueueCount(q, 0, 0, 0)))
                .toList();
    }

    /** Một trang task kèm tổng số. */
    public record StaffTaskPage(List<StaffTask> items, int page, int size, long total) {
    }

    private StaffTaskPage search(Long viewerId, boolean allScope, String queue, String status, Long assigneeId,
                                 Integer page, Integer size) {
        return search(viewerId, allScope, queue, status, assigneeId, null, page, size);
    }

    private StaffTaskPage search(Long viewerId, boolean allScope, String queue, String status, Long assigneeId,
                                 String scope, Integer page, Integer size) {
        int p = page == null ? 1 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 1 || s < 1 || s > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        List<String> visible = allScope ? List.of() : repository.queuesWithGroupPermission(viewerId, PERMISSION_VIEW);
        List<StaffTask> items = repository.search(allScope, viewerId, visible, queue, status, assigneeId, scope, s,
                (long) (p - 1) * s);
        long total = repository.count(allScope, viewerId, visible, queue, status, assigneeId, scope);
        return new StaffTaskPage(items, p, s, total);
    }

    // ------------------------------------------------------------------ Admin (AC-09)

    /**
     * POST /admin/tasks/{taskId}/revoke. Task IN_PROGRESS về OPEN ngay, ghi audit TASK_RELEASED kèm lý do.
     *
     * @throws ApiException 400 thiếu reason; 404 không có task; 409 task không IN_PROGRESS
     */
    @Transactional
    public StaffTask revoke(Long taskId, Long adminId, String reason) {
        String why = reason == null || reason.isBlank() ? null : reason.trim();
        if (why == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Reason is required");
        }
        StaffTask task = repository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, TASK_NOT_FOUND));
        if (!StaffTask.IN_PROGRESS.equals(task.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "Task is not in progress");
        }
        repository.reopenAny(taskId);
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("status", task.status());
        before.put("assignee_id", PublicId.format(PublicId.USER, task.assigneeId()));
        auditService.record(adminId, AuditAction.TASK_RELEASED, AUDIT_TARGET_TYPE, publicId(taskId), why, null, before,
                Map.of("status", StaffTask.OPEN, "released_by", "ADMIN"));
        return repository.findById(taskId).orElseThrow();
    }

    /**
     * POST /admin/tasks/{taskId}/reassign. Giao task OPEN/IN_PROGRESS cho một Staff thuộc nhóm của hàng;
     * lease (nếu hàng có) tính lại từ lúc giao. Người giữ cũ mất task ngay (thao tác tiếp => 409).
     *
     * @throws ApiException 404 không có task; 409 task đã đóng; 422 người nhận là Admin hoặc không thuộc nhóm của hàng
     */
    @Transactional
    public StaffTask reassign(Long taskId, Long adminId, Long assigneeId, String reason) {
        // Account -> task is also the lock order used by setLocked/claim. Never take these in reverse.
        boolean assigneeLocked = assigneeId != null && isLocked(assigneeId);
        StaffTask task = repository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, TASK_NOT_FOUND));
        if (!StaffTask.OPEN.equals(task.status()) && !StaffTask.IN_PROGRESS.equals(task.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "Task is already closed");
        }
        if (assigneeId == null || userRepository.findRoleNamesByUserId(assigneeId).contains(ADMIN_ROLE)
                || assigneeLocked
                || !repository.memberHasGroupPermission(assigneeId, task.queue(), PERMISSION_CLAIM)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "Assignee must be a staff member of the task queue");
        }
        // Admin giao lại cũng không vượt giới hạn task của người nhận (giao lại cho chính người đang giữ thì bỏ qua)
        if (!assigneeId.equals(task.assigneeId()) || !StaffTask.IN_PROGRESS.equals(task.status())) {
            requireCapacity(assigneeId, task.queue());
        }
        OffsetDateTime now = now();
        repository.assign(taskId, assigneeId, now, leaseExpiry(task.queue(), now));
        StaffTask after = repository.findById(taskId).orElseThrow();
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("status", task.status());
        before.put("assignee_id", PublicId.format(PublicId.USER, task.assigneeId()));
        Map<String, Object> afterData = new LinkedHashMap<>();
        afterData.put("status", after.status());
        afterData.put("assignee_id", PublicId.format(PublicId.USER, assigneeId));
        afterData.put("lease_expires_at", after.leaseExpiresAt() == null ? null : after.leaseExpiresAt().toString());
        auditService.record(adminId, AuditAction.TASK_REASSIGNED, AUDIT_TARGET_TYPE, publicId(taskId), reason, null,
                before, afterData);
        return after;
    }

    // ------------------------------------------------------------------ TaskLeaseScheduler

    /**
     * Trả các task hết lease về OPEN, xoá người nhận, ghi audit TASK_LEASE_EXPIRED (actor = người giữ trước đó).
     * Chỉ trả về OPEN, không tự duyệt hay từ chối.
     *
     * @return số task đã trả về OPEN trong lượt này
     */
    @Transactional
    public int expireLeases() {
        return reopenExpiredLeases(null);
    }

    /** Interactive reads/claim-next must see the whole expired backlog, not only one scheduler batch. */
    private void reopenAllExpiredLeases() {
        while (reopenExpiredLeases(null) == LEASE_BATCH_SIZE) {
            // Each batch clears status/lease, so the next query advances to the remaining rows.
        }
    }

    /**
     * Trả task hết lease về OPEN (tối đa {@value #LEASE_BATCH_SIZE}; taskId khác null => chỉ task đó) và ghi audit
     * TASK_LEASE_EXPIRED, trong transaction hiện tại. Dùng chung cho scheduler và cho list/claim/requireLease (AC-01).
     * Giữ nguyên created_at và sla_due_at.
     */
    private int reopenExpiredLeases(Long taskId) {
        List<ExpiredLease> expired = repository.expireLeases(now(), LEASE_BATCH_SIZE, taskId);
        for (ExpiredLease e : expired) {
            Map<String, Object> before = new LinkedHashMap<>();
            before.put("status", StaffTask.IN_PROGRESS);
            before.put("assignee_id", PublicId.format(PublicId.USER, e.previousAssigneeId()));
            before.put("lease_expires_at", e.leaseExpiresAt() == null ? null : e.leaseExpiresAt().toString());
            auditService.record(e.previousAssigneeId(), AuditAction.TASK_LEASE_EXPIRED, AUDIT_TARGET_TYPE,
                    publicId(e.taskId()), "Lease expired", null, before,
                    Map.of("status", StaffTask.OPEN, "released_by", "SYSTEM"));
        }
        return expired.size();
    }

    // ------------------------------------------------------------------ helpers

    public static String publicId(Long taskId) {
        return PublicId.format(TASK_PREFIX, taskId);
    }

    /** Lease còn hiệu lực: IN_PROGRESS, đúng người giữ, và chưa hết hạn (task không có lease thì luôn còn). */
    static boolean holdsValidLease(StaffTask task, Long userId, OffsetDateTime now) {
        return StaffTask.IN_PROGRESS.equals(task.status())
                && task.assigneeId() != null && task.assigneeId().equals(userId)
                && (task.leaseExpiresAt() == null || task.leaseExpiresAt().isAfter(now));
    }

    /** Task đang IN_PROGRESS có lease và lease đã hết. */
    static boolean leaseExpired(StaffTask task, OffsetDateTime now) {
        return StaffTask.IN_PROGRESS.equals(task.status())
                && task.leaseExpiresAt() != null && !task.leaseExpiresAt().isAfter(now);
    }

    /** Tài khoản bị khoá không nhận task mới, kể cả khi token cũ (tối đa 15 phút) còn hạn. */
    private void rejectLocked(Long userId) {
        if (isLocked(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ACCOUNT_LOCKED);
        }
    }

    private boolean isLocked(Long userId) {
        return repository.isUserLocked(userId);
    }

    private OffsetDateTime leaseExpiry(String queue, OffsetDateTime claimedAt) {
        return leaseProperties.leaseFor(queue).map((Duration d) -> claimedAt.plus(d)).orElse(null);
    }

    private void rejectAdmin(Long userId) {
        if (userRepository.findRoleNamesByUserId(userId).contains(ADMIN_ROLE)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ADMIN_CANNOT_CLAIM);
        }
    }

    private void requireQueueMember(Long userId, String queue) {
        if (!repository.memberHasGroupPermission(userId, queue, PERMISSION_CLAIM)) {
            throw new ApiException(HttpStatus.FORBIDDEN, WRONG_GROUP);
        }
    }

    private static String normalizeOptionalQueue(String queue) {
        return queue == null || queue.isBlank() ? null : normalizeQueue(queue);
    }

    private static String normalizeStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        String s = status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of(StaffTask.OPEN, StaffTask.IN_PROGRESS, StaffTask.DONE, StaffTask.CANCELLED).contains(s)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid status");
        }
        return s;
    }

    /** User của request hiện tại (Admin đổi nhóm/khoá Staff); không có request thì dùng fallback. */
    private static Long currentUserIdOr(Long fallback) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof com.nexus.backend.common.security.AuthenticatedUser u
                && u.userId() != null) {
            return u.userId();
        }
        return fallback;
    }

    private static String normalizeQueue(String queue) {
        String q = queue == null ? null : queue.trim().toUpperCase(java.util.Locale.ROOT);
        if (!TaskTypes.isQueue(q)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_QUEUE);
        }
        return q;
    }

    private void auditClaimed(Long userId, StaffTask claimed) {
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", claimed.status());
        after.put("queue", claimed.queue());
        after.put("assignee_id", PublicId.format(PublicId.USER, userId));
        after.put("lease_expires_at", claimed.leaseExpiresAt() == null ? null : claimed.leaseExpiresAt().toString());
        auditService.record(userId, AuditAction.TASK_CLAIMED, AUDIT_TARGET_TYPE, publicId(claimed.taskId()), null,
                null, Map.of("status", StaffTask.OPEN), after);
    }

    private static OffsetDateTime now() {
        // PostgreSQL lưu tới micro giây: cắt trước để giá trị trả về khớp giá trị đã lưu.
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
