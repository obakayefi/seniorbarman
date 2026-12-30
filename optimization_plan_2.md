# Optimization Plan 2 — Reliability, Provider Notifications, and Organizer Payouts

## Purpose

This plan records the project review findings, implemented provider/payout flows, and remaining financial reliability work. Organizers can see revenue and request a payout; admins can review and settle requests.

The current organizer process is informal: after an event concludes, the organizer contacts the founder with their details to settle proceeds. The replacement should make the figures visible and the request traceable while allowing ticket and application sales to continue after the event date or after it is marked concluded.

## Implementation status

- Provider request registration now attempts an admin email after saving a provider request. It uses the existing `ADMIN_EMAIL` setting and includes a review link; a mail failure is logged and does not undo registration.
- Organizer event details now show live gross revenue, 20% commission, 80% organizer share, paid-to-date, and outstanding balance. Financials refresh once per minute and do not stop when an event is concluded.
- Organizers can submit one pending payout request per event with payout/contact details. Admins can review, mark paid, or decline requests in the payout queue. Status changes are audit logged.
- The commission is currently fixed at 20%, and payouts are recorded as whole-request paid/declined actions. Partial payouts, refunds, provider fees, and historical commission-rate snapshots remain future work.
- Ticket and application payment verification now checks the Paystack amount and currency against the server-priced order/application before marking it paid. Ticket fulfillment is restricted to the owning user and successful orders, and uses a retryable generation lease with stable batch ticket numbers.
- Event type bulk deletion now requires an elevated role and writes an audit record.
- Revenue totals now use integer kobo internally and prefer the verified amount stored on ticket orders and applications.

## 1. Fix critical correctness and access-control issues

The following code risks from the initial review have been addressed in this pass:

1. **Event deletion:** `DELETE /api/events` is restricted to admins/devs and audited. Replace the bulk operation with per-event archival/deletion only if operational workflows need it.
2. **Paid ticket issuance:** both ticket fulfillment paths require a successful order and user ownership. Generation failures are retryable; deterministic ticket numbers and stable batch IDs prevent duplicate issuance on retries.
3. **Server pricing and payment reconciliation:** ticket prices/quantities are resolved from stored event tiers; orders persist the expected kobo amount before the Paystack URL is returned. Verification and webhooks compare the verified amount and currency before recording success. Application fees are also stored and checked.
4. **Still open — Redis/SSE support:** the event stream calls `duplicate()`, `on()`, and `subscribe()` on a client imported from `@upstash/redis`. Verify the deployed client supports this subscription pattern; if not, use a compatible Pub/Sub transport or remove/fallback from SSE. The existing `error-log.md` records a Redis broadcast timeout during check-in.

## 2. Admin notification for provider requests

### Current state

- Registration creates a `ProviderAccountRequest` for provider roles in `app/api/auth/register/route.ts`.
- Admins review requests through `app/api/admin/provider-requests`.
- Provider registration already attempts an admin notification using configured recipients, and mail failure does not undo registration. The remaining reliability gap is durable retry/idempotency (for example, an outbox) and monitoring delivery failures.

### Proposed flow

1. Preserve the existing behavior: after the user and provider request are successfully persisted, send an email notification to configured admin recipients.
2. Include the applicant's name/email, requested provider role, organization or team when supplied, submission time, and a direct link to the admin review screen. Do not include credentials or sensitive application data.
3. Treat email delivery as a side effect: a mail-provider failure must not undo registration or lose the request. Add durable retry/monitoring for the current best-effort send.
4. Prevent duplicate notifications on retries by associating delivery state with the request or using an idempotency key. Avoid notifying on ordinary attendee registration.
5. Confirm sender configuration and admin recipient configuration in deployment environments; never hardcode the founder's personal address.

## 3. Ongoing revenue and 20% commission visibility

### Product rule

For each event, show the organizer and admin the financial totals derived from successful, recorded transactions, regardless of whether the event date has passed or the event is marked concluded. Event completion must not freeze revenue accounting: late ticket purchases and paid applications continue to increase the totals as their payments are verified.

Use one consistent calculation:

- **Gross collected** = successful paid ticket orders + successful paid application fees.
- **Platform commission** = 20% of gross collected.
- **Organizer share / expected payout** = 80% of gross collected.
- **Paid out** = sum of admin-confirmed payout records.
- **Outstanding to organizer** = organizer share minus paid out.

Exclude pending, failed, and unpaid orders/applications. Free applications and complimentary tickets contribute zero gross. Use the transaction's verified amount when available; use stored order/application pricing only for legacy records where the actual verified amount was not saved, and flag those totals as estimated until reconciled. Apply currency-safe rounding consistently (NGN naira/kobo) and display the calculation so users can understand it. Refunds, chargebacks, and Paystack/provider fees are not represented consistently in the inspected schema; define how they affect gross and commission before implementing those cases.

### Existing data and reporting

- `TicketOrder` stores event, ticket selections, reference, payment status, and generated status.
- `EventApplication` stores payment status and `amountPaid` for paid application fees.
- `app/api/admin/events/[id]/route.ts` and `app/api/admin/events/[id]/orders/route.ts` already calculate parts of ticket revenue; the event detail endpoint also totals application revenue.
- `lib/eventRevenue.ts` is the shared calculation used by the admin event detail and organizer financials/payout flows. It now prefers verified kobo amounts and keeps legacy fallbacks. Keep payout totals based on payment records, not generated ticket documents alone.

### Organizer experience

1. Add a revenue/payout summary to each organizer event, including events marked concluded: gross collected, 20% platform commission, 80% expected organizer share, amount already paid, and outstanding balance.
2. Show a timestamp or refresh indicator and refresh the figures from verified records, not from a static event snapshot. Keep the display current as late sales and application fees settle.
3. Add a **Request payout / Contact admin** action. The organizer confirms their payout/contact details and submits a request against the server-calculated outstanding balance. Never accept an amount from the browser as authoritative.
4. Show payout request status and history: submitted, under review, approved, paid, or declined, with admin note and timestamps. Allow admin/founder to record the actual payment reference/date and amount paid; retain an audit trail and prevent paying the same balance twice.
5. If the outstanding amount is zero, explain why (no successful paid sales yet, or already settled) and disable an empty request.

### Admin/founder experience

- Add an event payout queue showing organizer, event, gross collected, commission, expected share, prior payments, outstanding amount, and latest request status.
- Let admins review organizer-submitted details, record partial or full payments, and leave a note. Update the outstanding amount from the ledger after each payout.
- Keep the event's operational `isEnded`/concluded state separate from its financial settlement state. Admins must be able to see and settle an event while new verified sales continue arriving.

### Data and consistency requirements

- Prefer an append-only `Payout`/`Settlement` record for every payment to an organizer, with event, organizer, amount, currency, status, reference, actor, timestamps, and notes. Calculate paid-to-date from these records instead of overwriting a single paid amount.
- Make payment verification and revenue aggregation idempotent. A repeated webhook or callback must not count a sale twice.
- Add appropriate indexes for event + payment status and payout lookup. Consider pagination/aggregation for large order histories.
- Decide whether platform commission is fixed at 20% for every event or snapshotted per event/order. The current request specifies 20%; snapshotting the rate on the financial record protects historical balances if policy changes later.
- For sports events, clarify who receives the organizer share when a team manager created or manages the event (creator, team, or another payee) before exposing payout details.

## 4. Performance and maintainability follow-ups

- Homepage settings/events use a 60-second `unstable_cache` entry while page rendering stays dynamic. Invalidate the `homepage-public-data` tag on event/settings mutations if one-minute staleness is too long.
- Homepage category cards are swipeable on mobile; the event row uses one booking modal and one shared countdown timer.
- Ticket listing still performs confirmed order fulfillment inline in the request. Move fulfillment to a durable background job when worker deployment is available; keep the current lease/idempotency behavior until then.
- `next.config.ts` has `typescript.ignoreBuildErrors: true`; remove it after existing type errors are understood and fixed so builds surface regressions.
- Ticket image export still imports `html-to-image` before the user requests an export. Defer those imports inside export handlers if route-level bundle measurements show a benefit.
- Review duplicate/overlapping animation, QR, icon, and notification dependencies before removing any. Remove unused packages only after confirming there are no remaining imports or runtime references.
- `app/api/bookings/route.ts` now validates and stores booking requests, then attempts an admin email. Add durable retry/delivery status; there is no admin booking queue yet.
- Decide whether free-ticket events need per-event inventory reservation and request throttling; the current server limits each request but does not reserve remaining stock across users.

## 5. Suggested delivery order

1. Confirm the payment/order updates against Paystack sandbox records and deploy with the expected NGN currency/metadata settings.
2. Add an outbox or durable queue for provider, booking, payout, and payment side effects; reconcile late/out-of-order Paystack events.
3. Decide and implement refund, chargeback, Paystack fee, and event-level payout recipient rules. Add an append-only payout ledger before supporting partial payments.
4. Design offline check-in as an explicit product contract. A QR code currently identifies a database record, so offline acceptance needs signed ticket claims, local duplicate detection, and conflict resolution on reconnect.
5. Capture mobile and desktop performance baselines and use them to prioritize remaining export/scanner bundle work.
6. Remove `typescript.ignoreBuildErrors` after resolving the existing type errors, then review dead flows and unused dependencies.

## Acceptance criteria and remaining gaps

- A provider-role registration creates one request and triggers one admin notification; an email outage does not lose the request or block registration.
- Both organizer and admin see the same per-event totals from the same calculation source.
- The displayed commission is 20% and expected organizer share is 80% of eligible collected revenue, with clear rounding and inclusion rules.
- Successful late ticket and application payments update revenue and commission even after the event date or conclusion flag.
- Pending/failed transactions do not increase payout balances; free admissions do not add revenue.
- Organizers can request payout against the calculated outstanding balance. Current admin settlement marks a request paid or declined as a whole; partial payments require the append-only payout ledger described above.
- Every payout and status change is traceable to an actor and timestamp.
