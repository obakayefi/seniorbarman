"use client";

import Image from "next/image";
import Link from "next/link";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import NotificationHub from "@/components/ui/NotificationHub";

export default function DashboardHeader() {
    return (
        <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between gap-3 border-b border-border bg-background/95 px-3 backdrop-blur sm:px-5">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <SidebarTrigger className="m-0 shrink-0 border-orange-200 bg-white text-orange-600 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white" />
                <Link href="/" aria-label="Senior Barman home" className="flex min-w-0 items-center">
                    <Image
                        src="/logo-lockup-light.png"
                        alt="Senior Barman"
                        width={160}
                        height={25}
                        className="h-6 w-auto dark:hidden"
                        priority
                    />
                    <Image
                        src="/logo-lockup-dark.png"
                        alt="Senior Barman"
                        width={160}
                        height={25}
                        className="hidden h-6 w-auto dark:block"
                        priority
                    />
                </Link>
                <span className="hidden border-l border-border pl-3 text-xs font-semibold text-muted-foreground sm:block">Workspace</span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                <ThemeToggle />
                <NotificationHub />
            </div>
        </header>
    );
}
