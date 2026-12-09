"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PixelActionButtonProps = React.ComponentProps<typeof Button> & {
  pixelColor?: string;
};

/** A prominent action button with a lightweight pointer-responsive pixel glow. */
export function PixelActionButton({
  children,
  className,
  pixelColor = "rgba(255,255,255,0.9)",
  onPointerMove,
  onPointerLeave,
  onClick,
  ...props
}: PixelActionButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const [pointer, setPointer] = React.useState({ x: 50, y: 50 });
  const [ripple, setRipple] = React.useState<{ x: number; y: number; key: number } | null>(null);

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: ((event.clientX - bounds.left) / bounds.width) * 100,
      y: ((event.clientY - bounds.top) / bounds.height) * 100,
    });
    onPointerMove?.(event);
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setRipple({ x: event.clientX - bounds.left, y: event.clientY - bounds.top, key: Date.now() });
    onClick?.(event);
  };

  return (
    <Button
      {...props}
      onPointerMove={handlePointerMove}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
      }}
      onClick={handleClick}
      className={cn("group relative isolate overflow-hidden", className)}
    >
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        style={{
          backgroundImage: `radial-gradient(circle, ${pixelColor} 1px, transparent 1.5px)`,
          backgroundSize: "6px 6px",
          maskImage: `radial-gradient(circle 88px at ${pointer.x}% ${pointer.y}%, black, transparent 100%)`,
          WebkitMaskImage: `radial-gradient(circle 88px at ${pointer.x}% ${pointer.y}%, black, transparent 100%)`,
        }}
      />
      {ripple && !prefersReducedMotion && (
        <motion.span
          key={ripple.key}
          aria-hidden="true"
          className="pointer-events-none absolute z-0 h-2 w-2 rounded-full bg-white/70"
          style={{ left: ripple.x - 4, top: ripple.y - 4 }}
          initial={{ scale: 0.5, opacity: 0.7 }}
          animate={{ scale: 16, opacity: 0 }}
          transition={{ duration: 0.42, ease: "easeOut" }}
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">{children}</span>
    </Button>
  );
}

