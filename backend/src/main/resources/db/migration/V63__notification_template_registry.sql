-- Admin template registry; event dispatchers are bound separately.
create table ops.notification_template (
    template_key varchar(50) primary key,
    document jsonb not null,
    revision integer not null default 0 check (revision >= 0),
    updated_by bigint references identity.users(user_id),
    updated_at timestamptz not null default now()
);
create table ops.notification_template_version (
    template_key varchar(50) not null references ops.notification_template(template_key),
    revision integer not null check (revision >= 0),
    document jsonb not null,
    updated_by bigint references identity.users(user_id),
    reason text not null,
    created_at timestamptz not null default now(),
    primary key (template_key, revision)
);

insert into ops.notification_template(template_key,document) values
('OTP_VERIFY', $json$
{
  "name":"Mã xác thực", "trigger":"Mẫu xác thực tài khoản", "audience":"USER", "channels":["EMAIL"],
  "variables":[
    {"name":"user_name","label":"Tên người dùng","sample":"Nguyễn An","required":false},
    {"name":"otp_code","label":"Mã OTP","sample":"123456","required":true},
    {"name":"expires_minutes","label":"Hiệu lực (phút)","sample":"5","required":true}
  ],
  "email":{"subject":"[Luna Cyana] Mã xác thực email của bạn","body":"Xin chào {{user_name}},\n\nMã xác thực của bạn là {{otp_code}}. Mã có hiệu lực {{expires_minutes}} phút và chỉ sử dụng một lần. Không chia sẻ mã này với bất kỳ ai.\n\nLuna Cyana","cta_label":""},
  "short_text":null
}$json$::jsonb),
('AUCTION_WIN', $json$
{
  "name":"Xác nhận thắng đấu giá", "trigger":"Mẫu thông báo kết quả đấu giá", "audience":"BUYER", "channels":["EMAIL","PUSH"],
  "variables":[
    {"name":"user_name","label":"Tên người mua","sample":"Nguyễn An","required":true},
    {"name":"lot_name","label":"Tên lô","sample":"Bình gốm","required":true},
    {"name":"ended_at","label":"Thời điểm kết thúc","sample":"20:00 26/11/2026","required":false},
    {"name":"hammer_price_vnd","label":"Giá thắng","sample":"1.000.000 đ","required":true},
    {"name":"deposit_deducted_vnd","label":"Cọc được trừ","sample":"100.000 đ","required":false},
    {"name":"amount_due_vnd","label":"Tiền hàng còn lại","sample":"900.000 đ","required":true},
    {"name":"payment_deadline","label":"Hạn thanh toán","sample":"20:00 27/11/2026","required":true}
  ],
  "email":{"subject":"[Luna Cyana] Kết quả đấu giá {{lot_name}}","body":"Xin chào {{user_name}},\n\nBạn đã thắng lô {{lot_name}} với giá {{hammer_price_vnd}}. Tiền hàng còn lại: {{amount_due_vnd}}. Vui lòng thanh toán trước {{payment_deadline}}. Phí giao hàng và tổng cuối cùng hiển thị khi thanh toán.\n\nLuna Cyana","cta_label":"Xem thanh toán"},
  "short_text":"Bạn thắng {{lot_name}}. Hạn thanh toán: {{payment_deadline}}."
}$json$::jsonb);

insert into ops.notification_template_version(template_key,revision,document,reason)
select template_key,revision,document,'Initial Luna Cyana template registry' from ops.notification_template;
