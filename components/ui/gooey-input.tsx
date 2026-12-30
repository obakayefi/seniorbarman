"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GooeyInputProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
  placeholder?: string;
  className?: string;
}

export function GooeyInput({ value, onValueChange, onSubmit, onClear, placeholder = "Search events...", className }: GooeyInputProps) {
  const [open, setOpen] = useState(true);
  const canSubmit = value.trim().length > 0;
  return (
    <motion.form onSubmit={(e) => { e.preventDefault(); if (canSubmit) onSubmit(); }} className={cn("relative flex h-12 min-w-0 items-center", className)}>
      <motion.div className="relative flex h-12 min-w-0 items-center" initial={false} animate={{ width: open ? "100%" : 150 }} transition={{ type: "spring", duration: 0.4, bounce: 0.25 }}>
      <button type="button" onClick={() => value ? onClear() : setOpen(true)} aria-label={value ? "Clear search" : "Open event search"} className="absolute left-1.5 z-10 flex size-8 items-center justify-center rounded-md text-orange-600 transition-colors hover:bg-orange-500/10 dark:text-orange-300">
        {value ? <X className="size-3.5" /> : <Search className="size-3.5" />}
      </button>
      <input value={value} onFocus={() => setOpen(true)} onChange={(e) => onValueChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (canSubmit) onSubmit(); } }} placeholder={placeholder} aria-label="Search events" className={cn("h-11 w-full rounded-md border border-border bg-background pl-11 pr-11 text-sm text-foreground shadow-sm outline-none transition-[opacity,width] focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20", !open && "cursor-pointer opacity-0")} readOnly={!open} />
      <button type="submit" aria-label="Search events" disabled={!canSubmit} onClick={() => setOpen(true)} className="absolute right-1.5 z-10 flex size-8 items-center justify-center rounded-md bg-orange-500 text-white transition-colors hover:bg-orange-400 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none">
        <Search className="size-3.5" />
      </button>
      </motion.div>
    </motion.form>
  );
}
