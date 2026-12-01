-- Lô đã có người thắng nhưng sản phẩm sau đó không còn được bán (vd. V62 ẩn sản phẩm "Mô hình xe" là xe thật):
-- người mua không thanh toán được (giỏ báo UNAVAILABLE) và lô đang chờ người bán bổ sung số đo nên không bao giờ hết hạn,
-- cọc bị giữ mãi. Huỷ kết quả lô (settlement_status = 'VOIDED'), hoàn 100% cọc về ví người thắng, không phạt ai.
-- Chỉ áp dụng khi chưa có đơn đã trả / đang chờ thanh toán cho sản phẩm và cọc của người thắng còn HELD.

create temporary table v66_void on commit drop as
select a.auction_id, a.product_id, d.deposit_id, d.user_id, d.required_amount as amount, w.wallet_id
from auction.auction a
join catalog.product p on p.product_id = a.product_id
join auction.auction_deposit d on d.auction_id = a.auction_id and d.user_id = a.winner_id and d.status = 'HELD'
join commerce.wallet w on w.user_id = d.user_id
where a.status = 'ENDED' and a.winner_id is not null and a.settlement_status is null
  and p.status <> 'ACTIVE'
  and not exists (select 1 from trading.order_product op join commerce.orders o on o.order_id = op.order_id
                  where op.product_id = a.product_id
                    and (o.payment_status in ('PAID', 'HELD', 'PENDING') or o.order_status in ('PAID', 'PROCESSING', 'SHIPPING', 'SHIPPED', 'DELIVERED', 'COMPLETED')))
  and w.held_balance >= d.required_amount;

update commerce.wallet w set held_balance = w.held_balance - v.total, balance = w.balance + v.total
from (select wallet_id, sum(amount) as total from v66_void group by wallet_id) v
where w.wallet_id = v.wallet_id;

insert into commerce.wallet_transaction (wallet_id, transaction_type, amount, status, auction_id, created_at)
select wallet_id, 'DEPOSIT_REFUND', amount, 'SUCCESS', auction_id, now() from v66_void;

update auction.auction_deposit d set status = 'REFUNDED', refunded_at = now()
from v66_void v where d.deposit_id = v.deposit_id;

update auction.auction a set settlement_status = 'VOIDED', awaiting_seller_data = false
from v66_void v where a.auction_id = v.auction_id;

delete from trading.cart_product cp using v66_void v where cp.product_id = v.product_id and cp.auction_id = v.auction_id;
