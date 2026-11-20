-- Chạy TRƯỚC khi áp V34__order_foundation.sql và lưu kết quả để đối chiếu với thông báo NOTICE/WARNING của migration.
SELECT 'orders_total'                         AS metric, count(*) AS n FROM commerce.orders
UNION ALL SELECT 'orders_status_' || order_status, count(*) FROM commerce.orders GROUP BY order_status
UNION ALL SELECT 'orders_without_items', count(*) FROM commerce.orders o
          WHERE NOT EXISTS (SELECT 1 FROM trading.order_product op WHERE op.order_id = o.order_id)
UNION ALL SELECT 'orders_seller_unresolvable', count(*) FROM commerce.orders o
          WHERE NOT EXISTS (SELECT 1 FROM trading.order_product op
                            JOIN catalog.inventory i ON i.inventory_id = op.inventory_id OR i.product_id = op.product_id
                            WHERE op.order_id = o.order_id)
UNION ALL SELECT 'orders_with_success_payment', count(DISTINCT order_id) FROM commerce.payment WHERE status = 'SUCCESS'
UNION ALL SELECT 'orders_with_pending_payment', count(DISTINCT order_id) FROM commerce.payment WHERE status = 'PENDING'
UNION ALL SELECT 'orders_with_several_sellers', count(*) FROM (
          SELECT op.order_id FROM trading.order_product op JOIN catalog.inventory i ON i.inventory_id = op.inventory_id
          GROUP BY op.order_id HAVING count(DISTINCT i.user_id) > 1) x
UNION ALL SELECT 'checkout_sessions_with_order', count(*) FROM commerce.checkout_session
          WHERE COALESCE(snapshot->>'orderId', snapshot->>'order_id') IS NOT NULL;
-- Sau migration: payment_status = PAID phải bằng orders_with_success_payment (trừ đơn cũ không có dòng payment).
