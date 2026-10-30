# VNPay and GHN checkout

## Setup

Keep PostgreSQL `Nexus` on port 5432. Flyway V10 adds parcel dimensions and the GHN dispatch queue.
It preserves V8/V9, historical GHTK records and existing payments. No credentials or demo data are seeded.

Create `backend/src/main/resources/application-local.yml` and fill in the keys listed in
`backend/.env.integrations.example` as YAML (`VNPAY_TMN_CODE: ...`). The `local` profile loads it automatically
and Git ignores it, so tokens and sandbox fixtures stay out of the repository. Environment variables still override it.
Use the hostname you open the frontend with in the return URLs (`http://localhost:1000/...`).

Without a public IPN URL (local development), VNPay payments stay pending until the reconciliation job
confirms them through QueryDr: first about 2 minutes after the attempt is created, then every 5 minutes.

VNPay needs merchant TmnCode/HashSecret, a registered public HTTPS IPN URL
`https://<backend-host>/api/v1/payments/vnpay/ipn`, and frontend return URLs for payment and wallet.
Redirect parameters never mark a transaction paid. Use the same frontend hostname before and after payment.

GHN defaults to **staging** at `https://dev-online-gateway.ghn.vn`. Use its staging token and Shop ID.
Set all GHN pickup fields and the corresponding Nexus warehouse ID. Production uses separate credentials;
paid orders automatically queue shipping, so do not switch to production for a demo.

## Parcel and address data

Each selected product needs packed `shipping_weight_grams`, `shipping_length_cm`, `shipping_width_cm`,
`shipping_height_cm` in `catalog.product`. No default measurements are invented by the application.
All selected lots must use the configured warehouse. One item uses service type 2 below 20kg;
multiple individually packed items, or >=20kg, use type 5 with each item's measurements.
Orders over 50kg or GHN's 5,000,000 VND declared-value limit are blocked for manual shipping arrangements.

Checkout offers GHN address dropdowns backed by authenticated `/api/v1/payments/ghn/locations/{level}`
(`provinces`, `districts?parent=<province-id>`, `wards?parent=<district-id>`).
The current checkout retains the three-level district-based address model supported by GHN.
The server independently resolves province/district/ward names, rejecting missing or ambiguous matches.

## Quotes and dispatch

New checkouts use GHN only; the former fixed GHN fee is removed. The existing authenticated
`POST /api/v1/payments/checkouts/{id}/shipping-quote` obtains GHN's total shipping fee, including insurance.
Quotes last five minutes and bind address, inventory, parcel measurements, shop and environment.
Payment revalidates these fields. Changing them or using an old GHTK quote requires a fresh quote.

Wallet and verified VNPay success queue GHN dispatch after the order is paid. No request ships an unpaid order.
COD is zero; shipping is charged to the shop because the buyer already paid it at checkout.
The durable queue uses a UUID-based client order code. After an ambiguous result/crash it looks up that code,
never blindly resubmitting the create request. Unknown dispatches need merchant review; no automatic refund
or delivery-status webhook is implemented. Old GHTK orders retain their legacy reconciliation path.

## Wallet and totals

Voucher discounts apply to merchandise. VAT is 10% of merchandise after the voucher, rounded to whole VND;
shipping is excluded from VAT. Held auction deposits are deducted after VAT and shipping.
VNPay top-ups credit the wallet only on a verified successful response, exactly once per top-up.
Visa and PayPal remain disabled with a Coming soon label.

## Verification

`npm.cmd run build` and `npm.cmd run lint` in frontend; `./mvnw.cmd test` in backend.
External staging checks require valid credentials, complete pickup data and measured or explicit test parcels.

Official references:
- https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
- https://developer.ghn.vn/vi/docs/order/calculate-fee
- https://developer.ghn.vn/vi/docs/order/create
- https://developer.ghn.vn/vi/docs/order/info-by-client-code
- https://developer.ghn.vn/vi/docs/master-data/get-province
