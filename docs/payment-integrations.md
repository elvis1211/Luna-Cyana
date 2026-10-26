# VNPay and GHTK checkout

## Local setup

Keep PostgreSQL `Nexus` on port 5432. Start the backend normally; Flyway applies V8 after V7.
No test products, users, balances or API keys are inserted by V8.

Copy the variable names from `backend/.env.integrations.example` into the IDE's backend run configuration,
or set them in PowerShell before `./mvnw.cmd spring-boot:run`. Spring Boot does **not** automatically read `.env` files.
Keep real keys in local environment variables, never in tracked files or the frontend.

VNPay needs a merchant sandbox TmnCode and HashSecret issued by VNPay. Register the public HTTPS IPN URL:
`https://<backend-host>/api/v1/payments/vnpay/ipn`.
VNPay cannot call a localhost IPN; use a reachable test backend or HTTPS tunnel.
Return URL goes to the frontend `/buyer/payment` and must match the merchant configuration.
The return page only reads authenticated backend status; query-string response codes cannot mark an order paid.
Use a consistent frontend hostname before/after the redirect to retain the login cookie.

GHTK needs a shop API token and real pickup contact/address. Obtain the token in the shop's API configuration.
The default GHTK base URL is the **live service**, not a simulated sandbox. Use the test environment supplied
by GHTK for your account before creating test shipments. A paid GHTK checkout will automatically submit a shipment.

## Shipping data

Set each product's real packed weight, in grams, in `catalog.product.shipping_weight_grams`.
Do not use invented default weights. The pickup warehouse ID must match the inventory used by checkout.
This version supports one configured pickup warehouse per checkout; split lots from different warehouses
into separate checkouts or configure a future per-warehouse pickup integration.
The buyer enters province, district, ward and detailed address using the existing payment address panel.

Choose GHTK, then **Get GHTK delivery fee**. The backend obtains transport/insurance charges from GHTK;
the quote is bound to the checkout, exact address, inventory and weight and is valid for five minutes.
Refresh after an address change or quote expiry. Missing configuration/weight or unavailable delivery blocks GHTK
checkout with an explanation. GHN retains the existing configured fee; this change does not integrate GHN APIs.

## Payment and recovery

- Wallet payment remains atomic and creates the order immediately.
- VNPay creates a `PAYMENT_PENDING` order, reserves the one available unit, and returns a signed payment URL.
  Repeating the same payment request returns the same URL/order. A different payload is rejected.
- A valid IPN must match merchant, HMAC-SHA512 signature, reference and exact VND amount multiplied by 100.
  Only confirmed transaction success marks the order paid. The wallet's available balance is not debited by VNPay;
  held auction deposit is applied exactly once.
- A verified failure releases stock and settlement reservations. Start a new checkout from the cart to retry.
- Pending transactions are queried using signed VNPay QueryDr responses after two minutes and then every five minutes.
  Unknown, missing, reversed or suspicious transactions remain pending for reconciliation; a timeout alone never
  treats an already-debited transaction as failed. Support must reconcile long-running unknown payments in the merchant portal.
  Automated refunds are outside this integration.
- Successful GHTK orders create `logistics.shipment` and a durable `logistics.ghtk_dispatch` job in the same DB transaction.
  The worker sends COD=0, shop-paid shipping, once payment commits. An ambiguous response is looked up using the same
  partner order reference; it is not blindly posted again. Unresolved/rejected shipments need merchant review.
  The payment screen shows the tracking reference or pending dispatch message. Delivery-event webhooks are not implemented.

## API endpoints

- `POST /api/v1/payments/checkouts/{id}/shipping-quote` — authenticated buyer, address body.
- `POST /api/v1/payments/checkouts/{id}/pay` — existing request; `method=wallet|vnpay`.
- `GET /api/v1/payments/checkouts/{id}` — owner-only status and receipt.
- `GET /api/v1/payments/checkouts/{id}/shipment` — owner-only dispatch status/tracking.
- `GET /api/v1/payments/vnpay/ipn` — public, signature verified; duplicate parameters rejected.

## Verification

Build frontend with `npm.cmd run build`; run backend tests with `./mvnw.cmd test`.
Before enabling real credentials, test invalid signatures/amounts, duplicate notifications, successful and failed payments,
quote/address changes, stock reservations and ambiguous GHTK responses. Provider sandbox end-to-end verification
still requires issued credentials, pickup data and a public IPN URL.

Official references:
- https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
- https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html
- https://api.ghtk.vn/docs/submit-order/calculate-shipping-fee/
- https://api.ghtk.vn/docs/submit-order/submit-order-express/
- https://api.ghtk.vn/docs/submit-order/tracking-status/
