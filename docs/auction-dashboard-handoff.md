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
production build pass. SQL has not been exercised against live PostgreSQL
in this session.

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
- v0.7 BR-BID-02 specifies a 10-minute window / 3-minute extension. The current
  Auction entity implements 5 / 5. This discrepancy is outside the route fix;
  neither bidding behavior nor dashboard policy constants are changed. The
  dashboard anti_snipe field remains unavailable rather than advertising a
  policy different from runtime behavior.
- None of these documents defines the complete AuctionOpsDashboard response or
  the activity/VIP/priority, success-rate comparison and monitoring telemetry
  rules. They do not resolve the outstanding S-17 questions.
