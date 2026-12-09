# Mobile Performance Measurement

## Status

Field measurement is prepared in code but has not started: this workspace has no Android device attached, and the Sentry account is not connected here. Deploy the instrumentation and collect real phone visits before calling this a baseline.

The root `WebVitalsReporter` sends Sentry distributions named `seniorbarman.web_vital.{cls,fcp,fid,inp,lcp,ttfb}`. Each measurement includes `device_class`, `viewport_class`, and a low-cardinality `route_group`. The Next.js/Sentry browser tracing integration also captures page-load Web Vitals.

## Targets

Use the 75th percentile for real-user data, segmented by mobile device class and route group:

- LCP: at most 2.5 seconds
- INP: at most 200 milliseconds
- CLS: at most 0.1

These are the current “good” Core Web Vitals thresholds at p75 ([web.dev](https://web.dev/articles/defining-core-web-vitals-thresholds)). Track FCP and TTFB as diagnostics, not as substitutes for the Core Web Vitals.

## Device and route matrix

Use at least one lower or mid-range Android phone and one iPhone, on the actual staging or production deployment. Include a normal mobile data connection and one weaker connection representative of users. Keep browser, OS, connection, viewport, build/release, and run date with each lab result.

Measure these flows:

1. Cold load of the homepage, then warm reload.
2. Swipe the homepage cards and scroll the Discover Events row.
3. Open an event detail page, then open and close the ticket modal.
4. Open a team page and move through the ticket purchase flow using Paystack test mode.
5. Open the scanner page and test camera startup and first scan on a real phone.

Run several cold and warm visits per device for directional lab comparisons. Use the Sentry field distribution for p75 decisions; a handful of manual runs is not a statistically reliable field baseline.

## Iteration loop

1. Record baseline values and identify the slowest route/metric segment.
2. Use Chrome/Safari remote inspection and a production build to attribute the cost to network, image bytes, JavaScript/hydration, server response, or interaction work.
3. Change one bottleneck at a time and repeat the same device/route runs.
4. Compare both lab results and Sentry p75 before and after rollout. Keep the change only when the target improves without regressions to checkout, accessibility, or low-end devices.

Do not report a speed improvement until the before/after data is available.
