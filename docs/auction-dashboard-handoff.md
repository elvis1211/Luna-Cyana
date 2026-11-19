# AUCTION dashboard handoff

GET /api/v1/staff/auctions/dashboard has a dedicated read-only controller and an
exact AUCTION.VIEW matcher before the existing review wildcard. Staff must also
belong to AUCTION because SUPPORT currently has AUCTION.VIEW too. ADMIN retains
access with AUCTION.VIEW. Review APIs, including AUC-010 detail IDs, are unchanged.

## Data contract

All frontend keys are retained. Unavailable fields are null and listed in
unavailable_fields; the UI shows missing data rather than measured zero.

- Live sessions: all ACTIVE auctions, ordered by end time then ID.
- Bid counts: VALID bids on ACTIVE auctions.
- Opening value: sum of opening prices of ACTIVE auctions.
- Current price: maximum VALID bid, falling back to opening price.
- Bid increment: shared BidIncrements policy, identical to the bidding API. New
  auctions use the saved percentage of opening price; legacy null percentages
  use the current-price policy. The cached bid_increment column is not used.
- Upcoming 24h: SCHEDULED auctions starting in [snapshot, snapshot + 24h).
- Categories: distinct category names of returned live sessions.
- generated_at: snapshot time in Asia/Ho_Chi_Minh.

TODAY (default) and LAST_7_DAYS are accepted; other ranges return 400. Available
metrics describe the current snapshot independently of range. Period-specific
success/comparison metrics remain unavailable.

Following the ticket owner's instruction to proceed, fields lacking confirmed
sources/rules remain null pending S-17 / SCRUM-539: live_activity, consignment
counts, VIP/tier/priority, hammer success rate and comparison, urgent appraisals,
anomaly detection, anti-sniping dashboard contract and guard engine telemetry.

No intervention APIs were added. Auto-bid, BidPlacementServiceImpl and callers
are untouched. Existing tests allow ADMIN as well as BUYER through Auto-bid;
that pre-existing behavior is preserved.

## S-20 coordination note - delivery pending

SecurityConfig.java adds only an exact GET dashboard AUCTION.VIEW matcher.
Existing review and /auto-bids/** rules are unchanged. No S-20 contact/channel
is available, so this note is prepared for handoff and has not been sent.

## Verification

Targeted tests cover dashboard routing, membership and permissions, range
validation, live-row mapping and unavailable metrics, alongside review,
Staff/Buyer/Seller and Auto-bid regression tests. Frontend TypeScript and
production build pass. StaffAuctionDashboardIntegrationTest exercises live
PostgreSQL and compares dashboard increments with the bidding API for legacy
auctions, no-bid auctions, and new auctions using 5%, 10% and custom 7.5%.

## Supplementary documents reviewed

The ticket owner supplied the Dev handoff, business specification v0.7 and API
comparison documents. These are reference material, not a request to execute
every migration/removal described in them. The explicit ticket constraints
continue to govern this change.

- v0.7 section 12.1 / BR-AUC-01 and API comparison section 4 call for removing
  Auto/Proxy Bid. This conflicts with the ticket's explicit instruction to keep
  Auto-bid. Auto-bid remains unchanged.
- v0.7 BR-STA-05 describes cancellation by authorized Auction Staff with reason,
  evidence and audit, rather than defining a read-only monitoring page. This
  ticket still explicitly restricts the dashboard namespace to reads; no cancel
  or intervention APIs are introduced here.
- Main now includes SCRUM-547's configured 10-minute window / 3-minute extension.
  Both the exact dashboard AUCTION.VIEW rule and the bid-increment AUCTION.APPROVE
  rule are retained when merging SecurityConfig. The dashboard anti_snipe field
  remains unavailable because its complete telemetry contract is not defined.
- None of these documents defines the complete AuctionOpsDashboard response or
  the activity/VIP/priority, success-rate comparison and monitoring telemetry
  rules. They do not resolve the outstanding S-17 questions.
