# Application Performance Optimization Plan

## Completed in this pass

- Homepage category cards swipe horizontally on mobile and use a three-column grid on larger screens.
- The Nigeria-wide football card image is resized and compressed; card imagery uses `next/image` with responsive sizes and lazy loading for the lower-priority card.
- Homepage event cards share one booking modal and one countdown interval.
- Homepage MongoDB settings and upcoming-event data use a 60-second `unstable_cache` entry while the page itself remains request-rendered. This avoids a build-time database dependency and bounds staleness to about one minute.
- Next image output is configured for AVIF and WebP where supported.
- A root Web Vitals reporter now sends Sentry distribution metrics for CLS, FCP, FID, INP, LCP, and TTFB, tagged with device class, viewport class, and route group.

These changes have not been benchmarked yet; no percentage or Core Web Vitals improvement is claimed.

## Next work

1. Deploy the reporter, collect enough real-user mobile data, and capture a desktop comparison. Track p75 LCP, INP, CLS, JavaScript size, and homepage TTFB before and after changes. See `MOBILE_PERFORMANCE.md` for the device and route matrix.
2. Check the event-card row and modal on narrow screens, keyboard navigation, and reduced-motion settings. Confirm that horizontal scrolling is discoverable without relying on hover controls.
3. Move `html-to-image` imports into the ticket export actions that use them. Scanner and QR code dependencies are already isolated to their own routes or components; avoid adding dynamic wrappers without a measured bundle benefit.
4. Keep the homepage cache TTL aligned with event freshness. If event/settings mutations need faster updates, invalidate the `homepage-public-data` tag from those mutation routes.
5. Review MongoDB indexes from real query plans, especially event date/type/archive queries and ticket orders by user/status/event.

## Notes on earlier proposals

- Use **INP** rather than FID when discussing interaction responsiveness; INP replaced FID as a Core Web Vital.
- The app-level `AppProvider` is mounted once in the root layout and fetches `/auth/me` once per provider mount. Local-storage auth caching is not recommended; keep the server cookie authoritative.
- Do not claim specific TTFB or battery savings until they are measured on representative devices and network conditions.
