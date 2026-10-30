# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Nexus is an OJT (on-the-job training) project that simulates a real auction marketplace. It serves no real customers today; its work is judged by mentors and instructors.

The simulated users, both based in Vietnam, are:

- **Buyer:** a collector who browses live and upcoming auctions, bids on lots, and pays for and receives what they win.
- **Seller:** someone who manages inventory, creates and edits auctions, and follows bids and results.

## Product Purpose

Nexus lets the team build and demonstrate a complete online auction flow, from listing a lot through bidding, closing, payment, and delivery. It should behave believably, like a real marketplace. Success means that flow works end to end and holds up when mentors and instructors evaluate it.

## Positioning

Nexus presents itself as a curated saleroom for luxury and collectible lots such as timepieces, jewelry, leather goods, and collectibles. This is the project's simulated identity, not a claim about a real business.

## Operating Context

- Buyers and sellers use separate, role-guarded areas of the web app (`/buyer/*`, `/seller/*`). Guests get a public home page and the sign-in flows.
- Bidding is time-bound, so the auction state, countdown, and current price are central to using the product.
- Money and delivery run on Vietnamese services: amounts in VND, VNPay and an in-app wallet for payment, GHN for shipping. Integrations are meant for sandbox or staging use.

## Capabilities and Constraints

- **Buyer flows with screens:** home, live auctions, lot detail with bidding and auto-bid, bid history, cart, payment, wallet, and profile.
- **Seller flows with screens:** dashboard, inventory, and auction create, edit, and detail.
- **Account flows:** registration, email OTP verification, login, and forgot password.
- **Backend modules:** the Spring Boot backend also has modules for deposits, campaigns, discounts, refunds, reviews, and watchlists. Not all of them have a user-facing flow yet; check the code before treating one as finished.
- **Not built:** `/buyer/products` still shows a Coming Soon page.
- **Mock data:** the frontend can run on a mock API through `VITE_USE_MOCK_API`, so a working screen does not prove the backend path works.
- **Shipping limit:** orders over 50 kg or over GHN's 5,000,000 VND declared-value limit are blocked for manual shipping arrangements, which matters for high-value lots.
- **Language:** the interface is in English today and should move to Vietnamese over time. No i18n setup exists yet, so the approach is undecided.
- **Undecided:** whether the project continues after OJT.

## Brand Commitments

The product name is Nexus.

## Evidence on Hand

- `seed data/` and the images in the frontend assets are demo content.
- There are no real customers, testimonials, partners, or transaction records.
- **Fictional content:** the claims on the guest home page (`frontend/src/pages/GuestHomePage.tsx`) are illustrative only. They include FINMA-regulated Swiss escrow, freeport vaults, multi-spectral authentication, Tier-1 underwriting, confidential paddles, and salerooms in Geneva, London, Zurich, and New York. Never treat them as facts, cite them as evidence, or build on them with new claims of the same kind.

## Product Principles

1. The end-to-end flow comes first: a lot should be able to go from listing to delivery without a dead end.
2. Be believable, not fabricated: simulate a real marketplace without presenting invented guarantees or proof as real.
3. Money and bid states must be unambiguous: buyers and sellers should always be able to tell the current price, time left, and what happened to their payment.
4. Design for Vietnamese users: language, currency, payment, and delivery should fit how they actually buy.

## Accessibility & Inclusion

No specific standard or user need has been set.
