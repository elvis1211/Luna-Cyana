-- Migration (S-01, SCRUM-513): tách STAFF thành 5 nhóm và phân quyền 3 lớp Role -> Nhóm -> Quyền kèm phạm vi.
-- Code kiểm tra theo permission, không theo tên nhóm. Phạm vi ALL đi vào token dạng "<CODE>:ALL" (xem StaffScope).
-- Không sửa V1-V22; mọi INSERT dùng ON CONFLICT để chạy được trên DB đã có seed tay.

CREATE TABLE identity.staff_group (
    group_code   VARCHAR(30)  PRIMARY KEY,
    group_name   VARCHAR(100) NOT NULL,
    description  TEXT
);

CREATE TABLE identity.group_permission (
    group_code     VARCHAR(30) NOT NULL REFERENCES identity.staff_group(group_code) ON DELETE CASCADE,
    permission_id  BIGINT      NOT NULL REFERENCES identity.permission(permission_id) ON DELETE CASCADE,
    scope          VARCHAR(10) NOT NULL DEFAULT 'ASSIGNED' CHECK (scope IN ('ASSIGNED', 'ALL')),
    PRIMARY KEY (group_code, permission_id)
);

CREATE TABLE identity.staff_group_member (
    user_id      BIGINT      NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    group_code   VARCHAR(30) NOT NULL REFERENCES identity.staff_group(group_code) ON DELETE CASCADE,
    assigned_by  BIGINT      REFERENCES identity.users(user_id) ON DELETE SET NULL, -- NULL: gán bởi migration
    assigned_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, group_code)
);

CREATE INDEX idx_staff_group_member_group ON identity.staff_group_member(group_code);

INSERT INTO identity.staff_group (group_code, group_name, description)
VALUES
    ('SUPPORT',    'Support',    'Hỗ trợ khách hàng, chỉ xem dữ liệu.'),
    ('REVIEW',     'Review',     'Kiểm duyệt sản phẩm do seller gửi.'),
    ('AUCTION',    'Auction',    'Định giá ký gửi, thiết lập và duyệt phiên đấu giá.'),
    ('OPERATIONS', 'Operations', 'Nhập kho và xuất kho.'),
    ('FINANCE',    'Finance',    'Duyệt payout và xem báo cáo doanh thu.')
ON CONFLICT (group_code) DO NOTHING;

-- 18 quyền mới.
INSERT INTO identity.permission (permission_name, code)
VALUES
    ('View staff tasks', 'TASK.VIEW'),
    ('Claim staff task', 'TASK.CLAIM'),
    ('Reassign staff task', 'TASK.REASSIGN'),
    ('Review submitted product', 'PRODUCT.REVIEW'),
    ('Approve product', 'PRODUCT.APPROVE'),
    ('Reject product', 'PRODUCT.REJECT'),
    ('View consignment', 'CONSIGNMENT.VIEW'),
    ('Propose consignment valuation', 'CONSIGNMENT.PROPOSE'),
    ('Set up auction', 'AUCTION.SETUP'),
    ('Schedule auction', 'AUCTION.SCHEDULE'),
    ('View inbound shipment', 'INBOUND.VIEW'),
    ('Receive inbound shipment', 'INBOUND.RECEIVE'),
    ('View outbound shipment', 'OUTBOUND.VIEW'),
    ('Dispatch outbound shipment', 'OUTBOUND.DISPATCH'),
    ('View payout', 'PAYOUT.VIEW'),
    ('Approve payout', 'PAYOUT.APPROVE'),
    ('View revenue report', 'REPORT.REVENUE.VIEW'),
    ('Manage staff groups', 'STAFF_GROUP.MANAGE')
ON CONFLICT (code) DO NOTHING;

-- Quyền của từng nhóm, phạm vi mặc định ASSIGNED.
-- SUPPORT: "các quyền xem" = các quyền chỉ đọc mà Support Staff có trong SRS (V13),
-- không gồm quyền xem nghiệp vụ của nhóm khác (CONSIGNMENT/INBOUND/OUTBOUND/PAYOUT/REPORT).
INSERT INTO identity.group_permission (group_code, permission_id)
SELECT g.group_code, p.permission_id
FROM (VALUES
    ('SUPPORT', 'TASK.VIEW'),
    ('SUPPORT', 'TASK.CLAIM'),
    ('SUPPORT', 'USER.VIEW'),
    ('SUPPORT', 'USER.LIST'),
    ('SUPPORT', 'USER.REPUTATION.VIEW'),
    ('SUPPORT', 'PRODUCT.VIEW'),
    ('SUPPORT', 'PRODUCT.LIST'),
    ('SUPPORT', 'PRODUCT.SEARCH'),
    ('SUPPORT', 'CATEGORY.VIEW'),
    ('SUPPORT', 'CATEGORY.LIST'),
    ('SUPPORT', 'ORDER.VIEW'),
    ('SUPPORT', 'ORDER.LIST'),
    ('SUPPORT', 'AUCTION.VIEW'),
    ('SUPPORT', 'AUCTION.LIST'),
    ('SUPPORT', 'AUCTION.VIEW_BID_HISTORY'),
    ('SUPPORT', 'SHIPPING.VIEW_SHIPMENT'),
    ('SUPPORT', 'REPUTATION.VIEW'),
    ('SUPPORT', 'REPUTATION.PENALTY.VIEW'),
    ('SUPPORT', 'NOTIFICATION.VIEW'),

    ('REVIEW', 'TASK.VIEW'),
    ('REVIEW', 'TASK.CLAIM'),
    ('REVIEW', 'PRODUCT.REVIEW'),
    ('REVIEW', 'PRODUCT.APPROVE'),
    ('REVIEW', 'PRODUCT.REJECT'),

    ('AUCTION', 'TASK.VIEW'),
    ('AUCTION', 'TASK.CLAIM'),
    ('AUCTION', 'CONSIGNMENT.VIEW'),
    ('AUCTION', 'CONSIGNMENT.PROPOSE'),
    ('AUCTION', 'AUCTION.SETUP'),
    ('AUCTION', 'AUCTION.SCHEDULE'),
    ('AUCTION', 'AUCTION.CANCEL'),
    ('AUCTION', 'AUCTION.VIEW'),
    ('AUCTION', 'AUCTION.REVIEW'),
    ('AUCTION', 'AUCTION.APPROVE'),
    ('AUCTION', 'AUCTION.REJECT'),

    ('OPERATIONS', 'TASK.VIEW'),
    ('OPERATIONS', 'TASK.CLAIM'),
    ('OPERATIONS', 'INBOUND.VIEW'),
    ('OPERATIONS', 'INBOUND.RECEIVE'),
    ('OPERATIONS', 'OUTBOUND.VIEW'),
    ('OPERATIONS', 'OUTBOUND.DISPATCH'),

    ('FINANCE', 'TASK.VIEW'),
    ('FINANCE', 'TASK.CLAIM'),
    ('FINANCE', 'PAYOUT.VIEW'),
    ('FINANCE', 'PAYOUT.APPROVE'),
    ('FINANCE', 'REPORT.REVENUE.VIEW')
) AS m(group_code, code)
JOIN identity.staff_group g ON g.group_code = m.group_code
JOIN identity.permission p ON p.code = m.code
ON CONFLICT DO NOTHING;

-- ADMIN: toàn bộ quyền (gồm 18 quyền mới; chỉ ADMIN có TASK.REASSIGN và STAFF_GROUP.MANAGE).
INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM identity.role r
CROSS JOIN identity.permission p
WHERE r.role_name = 'ADMIN'
ON CONFLICT DO NOTHING;

-- Staff hiện có vào REVIEW và AUCTION để không mất màn duyệt phiên cũ (quyền AUCTION.* chuyển sang nhóm AUCTION).
-- Chạy trước khi gỡ quyền khỏi role STAFF.
INSERT INTO identity.staff_group_member (user_id, group_code)
SELECT ru.user_id, g.group_code
FROM identity.role_user ru
JOIN identity.role r ON r.role_id = ru.role_id AND r.role_name = 'STAFF'
CROSS JOIN identity.staff_group g
WHERE g.group_code IN ('REVIEW', 'AUCTION')
ON CONFLICT DO NOTHING;

-- Role STAFF chỉ giữ AUTH.* và PROFILE.*; quyền nghiệp vụ lấy từ nhóm.
DELETE FROM identity.role_permission rp
USING identity.role r, identity.permission p
WHERE rp.role_id = r.role_id
  AND rp.permission_id = p.permission_id
  AND r.role_name = 'STAFF'
  AND p.code NOT LIKE 'AUTH.%'
  AND p.code NOT LIKE 'PROFILE.%';
