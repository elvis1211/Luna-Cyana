-- Thông báo chuông của Staff tạo trước đây ghép thẳng mã kỹ thuật vào nội dung, ví dụ
-- "Task TSK-325 (PRODUCT_REVISION_REVIEW) vừa vào hàng REVIEW." hay "Task TSK-015 (OPERATIONS) do ... giữ".
-- Từ nay StaffWorkGenerator ghi nhãn tiếng Việt (TaskTypes.TYPE_LABEL / QUEUE_LABEL); migration này đổi các
-- thông báo cũ sang cùng cách viết. Chỉ sửa chữ hiển thị, không đổi kind / link / source_key. Chạy lại không đổi gì thêm.

create temporary table v67_type (code text primary key, label text not null) on commit drop;
insert into v67_type values
  ('PRODUCT_REVIEW', 'Duyệt sản phẩm mới'),
  ('PRODUCT_REVISION_REVIEW', 'Duyệt bản chỉnh sửa'),
  ('AUCTION_REVIEW', 'Duyệt phiên đấu giá'),
  ('CONSIGNMENT_REQUEST', 'Yêu cầu ký gửi'),
  ('INBOUND_RECEIVE', 'Nhận hàng nhập kho'),
  ('OUTBOUND_DISPATCH', 'Xuất kho & bàn giao'),
  ('SUPPORT_REQUEST', 'Yêu cầu hỗ trợ'),
  ('PAYOUT_APPROVAL', 'Duyệt giải ngân'),
  ('REFUND_APPROVAL', 'Hoàn tiền khiếu nại'),
  ('RETURN_REVIEW', 'Xem xét hàng trả'),
  ('GHN_CLAIM_REVIEW', 'Khiếu nại GHN'),
  ('REPUTATION_APPEAL', 'Khiếu nại điểm uy tín'),
  ('ORDER_PICKUP_DELAY', 'GHN chưa lấy hàng'),
  ('ORDER_CANCEL_REVIEW', 'Xét lý do huỷ đơn'),
  ('PREMIUM_CHECK', 'Kiểm tra hàng Premium'),
  ('RELIST_INQUIRY', 'Hỏi đấu giá lại'),
  ('CONSIGNMENT_RETURN', 'Trả hàng ký gửi');

create temporary table v67_queue (code text primary key, label text not null) on commit drop;
insert into v67_queue values
  ('SUPPORT', 'Chăm sóc khách hàng'),
  ('REVIEW', 'Kiểm duyệt'),
  ('AUCTION', 'Đấu giá'),
  ('OPERATIONS', 'Kho & Vận hành'),
  ('FINANCE', 'Tài chính');

-- Task mới: "Task TSK-x (TYPE) vừa vào hàng QUEUE." -> "Task TSK-x · <loại> vừa vào hàng đợi <nhóm>."
update ops.staff_notification n
set body = m[1] || ' · ' || coalesce(t.label, 'task') || ' vừa vào hàng đợi ' || coalesce(q.label, 'của nhóm') || '.'
from (select notification_id, regexp_match(body, '^(Task TSK-\d+) \(([A-Z_]+)\) vừa vào hàng ([A-Z_]+)\.$') as m
      from ops.staff_notification where kind = 'TASK_NEW') x
left join v67_type t on t.code = x.m[2]
left join v67_queue q on q.code = x.m[3]
where n.notification_id = x.notification_id and x.m is not null;

-- Task quá hạn / không thao tác: "(QUEUE)" -> "(hàng đợi <nhóm>)"
update ops.staff_notification n
set body = regexp_replace(n.body, '^(Task TSK-\d+) \(' || q.code || '\)', '\1 (hàng đợi ' || q.label || ')')
from v67_queue q
where n.kind in ('TASK_OVERDUE', 'TASK_IDLE') and n.body ~ ('^Task TSK-\d+ \(' || q.code || '\)');

-- Khoá tự động do điểm uy tín: "(BUYER)" / "(SELLER)" -> người mua / người bán
update ops.staff_notification set body = replace(body, ' (BUYER) còn ', ' (người mua) còn ')
where kind = 'ACCOUNT_AUTO_LOCKED' and body like '% (BUYER) còn %';
update ops.staff_notification set body = replace(body, ' (SELLER) còn ', ' (người bán) còn ')
where kind = 'ACCOUNT_AUTO_LOCKED' and body like '% (SELLER) còn %';

-- Đơn huỷ phiên: "(Reserve 5000000đ)" -> "(giá sàn 5.000.000 đ)"
update ops.staff_notification
set body = regexp_replace(body, '\(Reserve (\d+)đ\)',
                          '(giá sàn ' || replace(to_char((regexp_match(body, '\(Reserve (\d+)đ\)'))[1]::numeric, 'FM999G999G999G999G990'), ',', '.') || ' đ)')
where kind = 'AUCTION_CANCEL_REQUEST' and body ~ '\(Reserve \d+đ\)';

-- Kháng nghị uy tín: "Support đề xuất" -> "Bộ phận CSKH đề xuất"
update ops.staff_notification set body = replace(body, 'Support đề xuất ', 'Bộ phận CSKH đề xuất ')
where kind = 'REPUTATION_APPEAL' and body like 'Support đề xuất %';
