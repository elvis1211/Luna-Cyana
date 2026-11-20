-- One checkout can contain several Sellers. Ownership belongs to each line,
-- not the first/minimum Seller on the shared order header.
ALTER TABLE trading.order_product ADD COLUMN seller_id BIGINT REFERENCES identity.users(user_id);

UPDATE trading.order_product op SET seller_id = i.user_id
FROM catalog.inventory i WHERE i.inventory_id = op.inventory_id;

-- Legacy lines without inventory_id: only use an unambiguous product owner.
UPDATE trading.order_product op SET seller_id = owners.seller_id
FROM (SELECT product_id, min(user_id) AS seller_id FROM catalog.inventory
      GROUP BY product_id HAVING count(DISTINCT user_id) = 1) owners
WHERE op.seller_id IS NULL AND owners.product_id = op.product_id;

UPDATE commerce.orders o SET seller_id = owners.seller_id
FROM (SELECT order_id, CASE WHEN count(*) = count(seller_id) AND count(DISTINCT seller_id) = 1
                           THEN min(seller_id) END AS seller_id
      FROM trading.order_product GROUP BY order_id) owners
WHERE owners.order_id = o.order_id;

-- A header without any lines cannot establish Seller ownership either.
UPDATE commerce.orders o SET seller_id = NULL
WHERE NOT EXISTS (SELECT 1 FROM trading.order_product op WHERE op.order_id = o.order_id);

CREATE INDEX idx_order_line_seller_order ON trading.order_product(seller_id,order_id) WHERE seller_id IS NOT NULL;
