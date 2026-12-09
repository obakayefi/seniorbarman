"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import Footer from "@/components/ui/Footer";
import NativeNavbar from "@/components/ui/navbar";

export default function PublicSiteChrome({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const isDashboard = pathname === "/u" || pathname.startsWith("/u/");

    if (isDashboard) return <>{children}</>;

    return (
        <>
            <NativeNavbar />
            <div className="min-h-screen flex flex-col w-full bg-background text-foreground transition-colors">
                <main className="flex-1 w-full">{children}</main>
                <Footer />
            </div>
        </>
    );
}
