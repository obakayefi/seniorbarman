"use client";

import { useReportWebVitals } from "next/web-vitals";
import * as Sentry from "@sentry/nextjs";

const WEB_VITALS = new Set(["CLS", "FCP", "FID", "INP", "LCP", "TTFB"]);

function getDeviceClass(userAgent: string) {
    if (/iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)) return "tablet";
    if (/iPhone|iPod|Android.*Mobile|Windows Phone|\bMobile\b/i.test(userAgent)) return "mobile";
    return "desktop";
}

function getRouteGroup(pathname: string) {
    if (pathname === "/") return "home";
    if (pathname === "/events" || pathname.startsWith("/events/")) return "events";
    if (pathname === "/teams" || pathname.startsWith("/teams/")) return "teams";
    if (pathname.startsWith("/auth/")) return "auth";
    if (pathname.startsWith("/u/a/")) return "admin";
    if (pathname.startsWith("/u/organizer/")) return "organizer";
    if (pathname.startsWith("/u/")) return "account";
    return "other";
}

export default function WebVitalsReporter() {
    useReportWebVitals((metric) => {
        const name = metric.name.toUpperCase();
        if (!WEB_VITALS.has(name) || !Number.isFinite(metric.value)) return;

        const deviceClass = getDeviceClass(navigator.userAgent);
        const viewportClass = window.matchMedia("(max-width: 767px)").matches ? "compact" : "wide";
        Sentry.metrics.distribution(
            `seniorbarman.web_vital.${name.toLowerCase()}`,
            metric.value,
            {
                ...(name === "CLS" ? {} : { unit: "millisecond" }),
                attributes: {
                    device_class: deviceClass,
                    viewport_class: viewportClass,
                    route_group: getRouteGroup(window.location.pathname),
                },
            }
        );
    });

    return null;
}
