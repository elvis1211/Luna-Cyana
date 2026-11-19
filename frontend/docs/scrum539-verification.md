# SCRUM-539: frontend with real backend

Verified on 19/11/2026. This ticket covers frontend integration defects; it does
not define the AUCTION dashboard KPI contract or authorize backend/seed changes.
Backend edits already present in the working tree belong to the earlier ticket.

## Implementation

- Buyer bid history already supports PENDING (Chưa có cọc) and falls back to that
  display for an unknown or missing deposit status.
- Admin overview, permissions and audit pages already use listAllStaff(). It now
  follows all reported pages with size=100, without the previous 20-page ceiling
  or premature termination on a short page. Invalid/incomplete pagination reports
  an error instead of silently returning a partial staff list.
- REVIEW home already uses Promise.allSettled. Today's completed count and recent
  history now have separate error states as well, preserving successful blocks.
- Staff routes, home dashboard selection and menus now require the matching
  staff_groups value as well as the existing permissions. Missing group data is
  denied. This consumes the existing /auth/me contract without changing the API.
  Mock account group fields were aligned with that existing contract.
- Consignment claim navigation already uses pricingPathAfterClaim(): no ID means
  no navigation and a visible message; a known queue item's ID can be used as a
  fallback. No entity ID is inferred from a generic task ID.
- All five group descriptions are already Vietnamese; the hardcoded ISO/IEC 27001
  badge is already absent from StaffSessionListPage.

## Checks completed

- Production build with VITE_USE_MOCK_API=false: passed (TypeScript + Vite).
- ESLint on changed TypeScript/TSX files: passed.
- node --test scripts/scrum539-regression.test.mjs: 4 tests passed. These are unit
  tests for cross-group/multi-group/missing-group access, missing consignment IDs,
  21-page pagination including short pages, and malformed pagination. They are
  supplementary checks, separate from the live integration checks below.
- Real Chromium browser against Vite at 127.0.0.1:1000 and Spring backend at
  localhost:5000 using the existing Nexus database: USE_MOCK was confirmed false.
  Buyer login and /buyer/history succeeded; bids, wallet and summary APIs returned
  200 with no JavaScript exceptions. The original Buyer had two HELD rows.
  After the ticket owner explicitly authorized new test accounts/fixtures, a
  separate Buyer fixture with a bid and no deposit was added. Its real response
  returned PENDING and /buyer/history rendered Chưa có cọc without errors.
- A browser evaluation checked the five-group access matrix, multi-group access,
  missing-group denial and safe consignment navigation helpers.

## Live Admin/Staff verification after fixture authorization

- Created an isolated admin, five single-group Staff accounts and a Buyer.
  An additional 96 temporary Staff fixtures exercised real multi-page loading:
  /admin/staff returned 102 Staff across two pages of size=100, both HTTP 200.
  The temporary pagination-only users were removed after verification.
- /admin/dashboard and /admin/audit-logs rendered with no API errors or pagination
  errors. /admin/permissions still receives 404 for /admin/staff-groups (missing
  backend API). Its requests now settle independently so the successful staff
  list is preserved: the Staff view rendered all 102 options while explicitly
  reporting the missing policy API and keeping unsourced policies read-only.
- /staff/home as REVIEW kept queue/holding blocks when both history calls
  returned actual 404 responses; queue calls returned 200.
- Checked all 25 combinations of five single-group Staff accounts and five
  protected route areas. Each account was allowed only in its own group area.
  No JavaScript exceptions occurred. An allowed route is not evidence that all
  that area's proposed backend APIs exist.
- Claimed the isolated AUCTION task through the real API. It returned
  IN_PROGRESS without consignment_id. The navigation helper returned null,
  preventing the invalid URL; supplying a known queue item's ID produced the
  expected encoded detail URL. Released the task successfully (200) afterward.

## Retained local test accounts

Password for these isolated fixtures: `Scrum539!Local2026`.

| Role/group | Email |
| --- | --- |
| Admin | admin@scrum539.test |
| Buyer (PENDING bid) | buyer@scrum539.test |
| REVIEW | staff.review@scrum539.test |
| AUCTION | staff.auction@scrum539.test |
| OPERATIONS | staff.operations@scrum539.test |
| FINANCE | staff.finance@scrum539.test |
| SUPPORT | staff.support@scrum539.test |

Fixture product: SCRUM-539 QA pending deposit (product_id=1860). Fixture task:
TSK-001, ref_type=SCRUM539_QA; it is a synthetic generic task for verifying the
missing-consignment guard, not a real consignment entity. Existing seed users
were not changed, and fixture creation is not an application migration.

## Remaining backend dependencies

The missing /admin/staff-groups API still prevents loading real group policies.
The missing consignment queue/appraisal APIs prevent a full queue-to-detail UI
test (AC-05). Fixtures cannot supply missing endpoints. No backend API or schema
changes were made under SCRUM-539 to bypass these dependencies.
