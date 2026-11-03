-- One checkout can ship from several vaults: one GHN parcel (dispatch row + shipment row) per vault, same buyer address.
-- client_order_code is already unique per parcel, so it becomes the key instead of order_id.
ALTER TABLE logistics.ghn_dispatch
    DROP CONSTRAINT ghn_dispatch_pkey,
    DROP CONSTRAINT ghn_dispatch_client_order_code_key,
    ADD CONSTRAINT ghn_dispatch_pkey PRIMARY KEY (client_order_code);
CREATE INDEX idx_ghn_dispatch_order ON logistics.ghn_dispatch(order_id);

-- Per-parcel GHN fees, in the same order as payload->'parcels'; fee stays the total charged to the buyer.
ALTER TABLE commerce.shipping_quote ADD COLUMN parcel_fees JSONB;
