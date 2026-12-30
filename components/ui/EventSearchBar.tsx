"use client";
import { useState } from "react";
import { GooeyInput } from "@/components/ui/gooey-input";

export function EventSearchBar({ placeholder = "Search events...", onSearch, className = "" }: { placeholder?: string; onSearch?: (query: string) => void; className?: string }) {
  const [query, setQuery] = useState("");
  const submit = () => onSearch?.(query.trim());
  const clear = () => { setQuery(""); onSearch?.(""); };
  return <GooeyInput value={query} onValueChange={(value) => { setQuery(value); if (!value.trim()) onSearch?.(""); }} onClear={clear} onSubmit={submit} placeholder={placeholder} className={`w-full flex-1 ${className}`} />;
}
