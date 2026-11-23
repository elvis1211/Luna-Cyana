-- Đợt 7 v0.8 (mục 6.8, BR-STA-05, BR-AUC-06): hủy phiên theo ngưỡng Reserve.
-- Dưới ngưỡng (mặc định 50 triệu): Auction Staff hủy ngay (đơn ghi APPROVED, direct = true).
-- Từ ngưỡng trở lên: đơn PENDING chờ Admin duyệt. Mỗi phiên chỉ có một đơn PENDING.
create table if not exists ops.auction_cancel_request (
    request_id     bigserial primary key,
    auction_id     bigint        not null references auction.auction (auction_id),
    reserve_price  numeric(18, 2),
    threshold      numeric(18, 2) not null,
    reason         text          not null check (btrim(reason) <> ''),
    evidence       jsonb         not null default '[]'::jsonb,
    requested_by   bigint        not null references identity.users (user_id),
    status         varchar(20)   not null default 'PENDING'
        check (status in ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'VOID')),
    direct         boolean       not null default false,
    decided_by     bigint references identity.users (user_id),
    decided_at     timestamptz,
    decision_note  text,
    bid_count      integer       not null default 0,
    refunded_deposits integer    not null default 0,
    created_at     timestamptz   not null default now()
);

create unique index if not exists ux_auction_cancel_request_pending
    on ops.auction_cancel_request (auction_id) where status = 'PENDING';
create index if not exists ix_auction_cancel_request_status
    on ops.auction_cancel_request (status, created_at);
