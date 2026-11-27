package com.nexus.backend.staffgroup.service;

import com.nexus.backend.audit.service.AuditService;
import com.nexus.backend.auth.repository.RefreshTokenRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.response.PaginationResponse;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.staffgroup.dto.StaffCountSummaryResponse;
import com.nexus.backend.staffgroup.dto.StaffGroupPolicyListResponse;
import com.nexus.backend.staffgroup.dto.StaffGroupsResponse;
import com.nexus.backend.staffgroup.dto.StaffLockResponse;
import com.nexus.backend.staffgroup.dto.StaffListResponse;
import com.nexus.backend.staffgroup.dto.StaffSummaryResponse;
import com.nexus.backend.staffgroup.entity.StaffGroupMember;
import com.nexus.backend.staffgroup.repository.StaffAdminRepository;
import com.nexus.backend.staffgroup.repository.StaffGroupMemberRepository;
import com.nexus.backend.staffgroup.repository.StaffGroupRepository;
import com.nexus.backend.task.service.StaffTaskService;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nhóm Staff (S-01): kiểm tra mã nhóm, thay toàn bộ nhóm của một Staff, danh sách Staff cho Admin.
 * Mã nhóm hợp lệ lấy từ identity.staff_group, không hard-code trong code.
 */
@Service
public class StaffGroupService {

    public static final String INVALID_STAFF_GROUP = "Invalid staff group";
    public static final String AUDIT_ACTION = "STAFF_GROUPS_CHANGED";
    /** Mã audit khi Admin khoá / mở khoá Staff (chưa có trong AuditAction của S-02 nên khai báo ở đây như AUDIT_ACTION). */
    public static final String AUDIT_STAFF_LOCKED = "STAFF_LOCKED";
    public static final String AUDIT_STAFF_UNLOCKED = "STAFF_UNLOCKED";
    public static final String NOT_STAFF = "User not found or not a STAFF";
    private static final String AUDIT_TARGET_TYPE = "USER";

    private static final String STAFF_ROLE = "STAFF";
    private static final int DEFAULT_SIZE = 20;
    private static final int MAX_SIZE = 100;

    private final StaffGroupRepository staffGroupRepository;
    private final StaffGroupMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final StaffTaskService staffTaskService;
    private final StaffAdminRepository staffAdminRepository;
    private final RefreshTokenRepository refreshTokenRepository;

    public StaffGroupService(StaffGroupRepository staffGroupRepository, StaffGroupMemberRepository memberRepository,
                             UserRepository userRepository, AuditService auditService, StaffTaskService staffTaskService,
                             StaffAdminRepository staffAdminRepository, RefreshTokenRepository refreshTokenRepository) {
        this.staffAdminRepository = staffAdminRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.staffGroupRepository = staffGroupRepository;
        this.memberRepository = memberRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.staffTaskService = staffTaskService;
    }

    /** Mã nhóm hợp lệ, loại trùng và sắp xếp. Rỗng, null hoặc có mã không tồn tại => 400 "Invalid staff group". */
    public List<String> validateGroupCodes(Collection<String> groupCodes) {
        if (groupCodes == null || groupCodes.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_STAFF_GROUP);
        }
        TreeSet<String> codes = new TreeSet<>();
        for (String code : groupCodes) {
            if (code == null || code.isBlank()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_STAFF_GROUP);
            }
            codes.add(code.trim());
        }
        if (staffGroupRepository.findAllById(codes).size() != codes.size()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, INVALID_STAFF_GROUP);
        }
        return new ArrayList<>(codes);
    }

    /**
     * Ghi đè toàn bộ nhóm của user (không kiểm tra role; gọi trong transaction của người gọi) và ghi audit
     * STAFF_GROUPS_CHANGED cùng transaction. Trả danh sách mã nhóm sau khi ghi. Token cũ giữ nhóm cũ đến khi được cấp lại.
     */
    @Transactional
    public List<String> replaceGroups(Long userId, Collection<String> groupCodes, Long actorId) {
        List<String> codes = validateGroupCodes(groupCodes);
        List<String> before = memberRepository.findGroupCodesByUserId(userId);
        memberRepository.deleteByUserId(userId);
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<StaffGroupMember> members = new ArrayList<>();
        for (String code : codes) {
            StaffGroupMember member = new StaffGroupMember();
            member.getId().setUserId(userId);
            member.getId().setGroupCode(code);
            member.setAssignedBy(actorId);
            member.setAssignedAt(now);
            members.add(member);
        }
        memberRepository.saveAll(members);
        auditService.log(actorId, AUDIT_ACTION, AUDIT_TARGET_TYPE, PublicId.format(PublicId.USER, userId), null, null,
                Map.of("staff_groups", before), Map.of("staff_groups", codes));
        return codes;
    }

    /** PUT /api/v1/admin/staff/{userId}/groups. 404 nếu user không tồn tại hoặc không phải STAFF. */
    @Transactional
    public StaffGroupsResponse setGroups(Long actorId, Long userId, Collection<String> groupCodes) {
        List<String> codes = validateGroupCodes(groupCodes);
        if (userId == null || !userRepository.existsById(userId)
                || !userRepository.findRoleNamesByUserId(userId).contains(STAFF_ROLE)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "User not found or not a STAFF");
        }
        // Xếp hàng với các lần nhận task đang chạy của Staff này (claim khoá cùng dòng) trước khi đổi nhóm
        staffAdminRepository.lockUser(userId);
        List<String> saved = replaceGroups(userId, codes, actorId);
        // Task IN_PROGRESS ở hàng của nhóm vừa bị gỡ về lại OPEN ngay, không chờ token hết hạn
        int releasedTasks = staffTaskService.releaseByAssignee(userId, saved);
        return new StaffGroupsResponse(PublicId.format(PublicId.USER, userId), saved, releasedTasks);
    }

    /** GET /api/v1/admin/staff. page bắt đầu từ 1, size mặc định 20, tối đa 100. group sai mã => 400. */
    @Transactional(readOnly = true)
    public StaffListResponse list(String group, String keyword, Integer page, Integer size) {
        int p = page == null ? 1 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 1 || s < 1 || s > MAX_SIZE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        }
        String groupCode = group == null || group.isBlank() ? null : group.trim();
        if (groupCode != null && !staffGroupRepository.existsById(groupCode)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid group");
        }
        String kw = keyword == null || keyword.isBlank() ? null : keyword.trim();

        Page<StaffGroupMemberRepository.StaffRow> rows = memberRepository.searchStaff(groupCode, kw, PageRequest.of(p - 1, s));
        List<Long> userIds = rows.getContent().stream().map(StaffGroupMemberRepository.StaffRow::getUserId).toList();
        Map<Long, List<String>> groupsByUser = new HashMap<>();
        if (!userIds.isEmpty()) {
            for (Object[] row : memberRepository.findGroupCodesByUserIds(userIds)) {
                groupsByUser.computeIfAbsent((Long) row[1], k -> new ArrayList<>()).add((String) row[0]);
            }
        }
        List<StaffSummaryResponse> data = rows.getContent().stream()
                .map(r -> new StaffSummaryResponse(PublicId.format(PublicId.USER, r.getUserId()), r.getUserName(),
                        r.getUserMail(), r.getFullName(), groupsByUser.getOrDefault(r.getUserId(), List.of()),
                        Boolean.TRUE.equals(r.getLocked()), r.getCreatedAt()))
                .toList();
        return new StaffListResponse(data, PaginationResponse.of(p, s, rows.getTotalElements()));
    }

    /**
     * PUT /api/v1/admin/staff/{userId}/lock. Dùng cột có sẵn identity.users.is_locked (đăng nhập và refresh token đã
     * chặn tài khoản bị khoá, nên token cũ hết hiệu lực trong tối đa 15 phút). Khi khoá, mọi task IN_PROGRESS của Staff
     * về OPEN ngay (BR-TASK-07) nên token cũ thao tác tiếp nhận 409. Ghi audit STAFF_LOCKED/STAFF_UNLOCKED kèm lý do.
     *
     * @throws ApiException 400 thiếu locked; 404 user không tồn tại hoặc không phải STAFF
     */
    @Transactional
    public StaffLockResponse setLocked(Long actorId, Long userId, Boolean locked, String reason) {
        if (locked == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "locked is required");
        }
        Boolean before = userId == null ? null : staffAdminRepository.findStaffLocked(userId);
        if (before == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, NOT_STAFF);
        }
        String why = reason == null || reason.isBlank() ? null : reason.trim();
        staffAdminRepository.setLocked(userId, locked);
        int releasedTasks = 0;
        if (locked) {
            // Thu hồi mọi task đang giữ (keepQueues rỗng). Gọi cả khi đã khoá sẵn để không còn task nào kẹt.
            releasedTasks = staffTaskService.releaseByAssignee(userId, List.of());
            // refresh không kiểm tra is_locked: thu hồi refresh token để phiên cũ hết khi access token hết hạn (<= 15 phút)
            refreshTokenRepository.revokeAllByUserId(userId, OffsetDateTime.now(ZoneOffset.UTC));
        }
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("is_locked", locked);
        after.put("released_tasks", releasedTasks);
        auditService.record(actorId, locked ? AUDIT_STAFF_LOCKED : AUDIT_STAFF_UNLOCKED, AUDIT_TARGET_TYPE,
                PublicId.format(PublicId.USER, userId), why, null, Map.of("is_locked", before), after);
        return new StaffLockResponse(PublicId.format(PublicId.USER, userId), locked, releasedTasks);
    }

    /** GET /api/v1/admin/staff/summary: số Staff (tổng / hoạt động / bị khoá) và theo từng nhóm. */
    @Transactional(readOnly = true)
    public StaffCountSummaryResponse summary() {
        StaffAdminRepository.StaffTotals totals = staffAdminRepository.staffTotals();
        List<StaffCountSummaryResponse.GroupCount> groups = staffAdminRepository.groupCounts().stream()
                .map(g -> new StaffCountSummaryResponse.GroupCount(g.groupCode(), g.groupName(), g.total(),
                        g.total() - g.locked(), g.locked()))
                .toList();
        return new StaffCountSummaryResponse(totals.total(), totals.total() - totals.locked(), totals.locked(), groups);
    }

    /** GET /api/v1/admin/staff-groups: mọi nhóm Staff kèm quyền và phạm vi đang gán (chỉ đọc). */
    @Transactional(readOnly = true)
    public StaffGroupPolicyListResponse groupPolicies() {
        Map<String, List<StaffAdminRepository.GroupPermissionRow>> byGroup = new HashMap<>();
        for (StaffAdminRepository.GroupPermissionRow row : staffAdminRepository.groupPermissions()) {
            byGroup.computeIfAbsent(row.groupCode(), k -> new ArrayList<>()).add(row);
        }
        List<StaffGroupPolicyListResponse.Group> groups = staffAdminRepository.groupCounts().stream()
                .map(g -> {
                    List<StaffAdminRepository.GroupPermissionRow> perms = byGroup.getOrDefault(g.groupCode(), List.of());
                    String scope = perms.stream().anyMatch(p -> "ALL".equals(p.scope())) ? "ALL" : "ASSIGNED";
                    return new StaffGroupPolicyListResponse.Group(g.groupCode(), g.groupName(), g.description(),
                            g.total(), g.total() - g.locked(), scope,
                            perms.stream().map(StaffAdminRepository.GroupPermissionRow::code).toList(),
                            perms.stream().map(p -> new StaffGroupPolicyListResponse.PermissionScope(p.code(), p.name(),
                                    p.scope())).toList(),
                            null);
                })
                .toList();
        return new StaffGroupPolicyListResponse(groups);
    }
}
