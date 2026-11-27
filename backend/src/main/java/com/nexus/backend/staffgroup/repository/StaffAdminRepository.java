package com.nexus.backend.staffgroup.repository;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * SQL cho các API Admin về tài khoản Staff (khoá/mở khoá, thống kê, ma trận quyền theo nhóm).
 * Dùng JdbcTemplate đọc/ghi thẳng DB để kết quả khớp dữ liệu thật trong cùng transaction (không qua cache JPA).
 * Khoá tài khoản dùng cột có sẵn identity.users.is_locked (đăng nhập/refresh đã chặn khi cột này true).
 */
@Repository
public class StaffAdminRepository {

    private final JdbcTemplate jdbc;

    public StaffAdminRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** is_locked của user có role STAFF; null nếu user không tồn tại hoặc không phải STAFF. */
    public Boolean findStaffLocked(Long userId) {
        List<Boolean> rows = jdbc.queryForList("""
                select u.is_locked
                from identity.users u
                where u.user_id = ?
                  and exists (select 1 from identity.role_user ru
                              join identity.role r on r.role_id = ru.role_id
                              where ru.user_id = u.user_id and r.role_name = 'STAFF')
                for update of u""", Boolean.class, userId);
        return rows.isEmpty() ? null : Boolean.TRUE.equals(rows.get(0));
    }

    /**
     * Khoá dòng tài khoản trong transaction hiện tại. Nhận task cũng khoá dòng này trước khi kiểm tra nhóm, nên đổi nhóm và nhận
     * task của cùng một Staff chạy lần lượt: task vừa nhận ở nhóm bị gỡ luôn được thu hồi (không lọt khi hai thao tác xen nhau).
     */
    public void lockUser(Long userId) {
        jdbc.queryForList("select user_id from identity.users where user_id = ? for update", Long.class, userId);
    }

    public int setLocked(Long userId, boolean locked) {
        return jdbc.update("update identity.users set is_locked = ? where user_id = ?", locked, userId);
    }

    /** Tổng số tài khoản STAFF và số đang bị khoá. */
    public record StaffTotals(long total, long locked) {
    }

    public StaffTotals staffTotals() {
        return jdbc.queryForObject("""
                select count(*), count(*) filter (where u.is_locked)
                from identity.users u
                where exists (select 1 from identity.role_user ru
                              join identity.role r on r.role_id = ru.role_id
                              where ru.user_id = u.user_id and r.role_name = 'STAFF')""",
                (rs, i) -> new StaffTotals(rs.getLong(1), rs.getLong(2)));
    }

    /** Một nhóm Staff kèm số thành viên (role STAFF) và số đang bị khoá. */
    public record GroupCount(String groupCode, String groupName, String description, long total, long locked) {
    }

    /** Mọi nhóm trong identity.staff_group (kể cả nhóm chưa có ai), sắp theo group_code. */
    public List<GroupCount> groupCounts() {
        return jdbc.query("""
                select g.group_code, g.group_name, g.description,
                       count(u.user_id), count(u.user_id) filter (where u.is_locked)
                from identity.staff_group g
                left join identity.staff_group_member m on m.group_code = g.group_code
                left join identity.users u on u.user_id = m.user_id
                     and exists (select 1 from identity.role_user ru
                                 join identity.role r on r.role_id = ru.role_id
                                 where ru.user_id = u.user_id and r.role_name = 'STAFF')
                group by g.group_code, g.group_name, g.description
                order by g.group_code""",
                (rs, i) -> new GroupCount(rs.getString(1), rs.getString(2), rs.getString(3), rs.getLong(4),
                        rs.getLong(5)));
    }

    /** Một quyền đang gán cho nhóm (identity.group_permission) kèm phạm vi ASSIGNED/ALL. */
    public record GroupPermissionRow(String groupCode, String code, String name, String scope) {
    }

    public List<GroupPermissionRow> groupPermissions() {
        return jdbc.query("""
                select gp.group_code, p.code, p.permission_name, gp.scope
                from identity.group_permission gp
                join identity.permission p on p.permission_id = gp.permission_id
                order by gp.group_code, p.code""",
                (rs, i) -> new GroupPermissionRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4)));
    }
}
