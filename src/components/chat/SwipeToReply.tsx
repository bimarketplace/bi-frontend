"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowTurnBackwardIcon } from "hugeicons-react";

const TRIGGER_PX = 60;
const MAX_PX = 80;

/**
 * Swipe a message to the right to reply to it, like WhatsApp.
 * A reply arrow fades in behind the message as it is dragged.
 */
export default function SwipeToReply({
  children,
  onReply,
}: {
  children: ReactNode;
  onReply: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const isHorizontal = useRef<boolean | null>(null);
  const hasTriggered = useRef(false);

  const reset = () => {
    start.current = null;
    isHorizontal.current = null;
    hasTriggered.current = false;
    setOffset(0);
  };

  return (
    <div
      className="relative touch-pan-y overflow-x-hidden"
      onTouchStart={(e) => {
        const touch = e.touches[0];
        start.current = { x: touch.clientX, y: touch.clientY };
        isHorizontal.current = null;
        hasTriggered.current = false;
      }}
      onTouchMove={(e) => {
        if (!start.current) return;
        const touch = e.touches[0];
        const dx = touch.clientX - start.current.x;
        const dy = touch.clientY - start.current.y;
        // Decide once per gesture whether this is a sideways swipe or a scroll.
        if (isHorizontal.current === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
          isHorizontal.current = Math.abs(dx) > Math.abs(dy);
        }
        if (!isHorizontal.current) return;
        const next = Math.max(0, Math.min(MAX_PX, dx));
        setOffset(next);
        if (next >= TRIGGER_PX && !hasTriggered.current) {
          hasTriggered.current = true;
          navigator.vibrate?.(15);
        }
      }}
      onTouchEnd={() => {
        if (hasTriggered.current) onReply();
        reset();
      }}
      onTouchCancel={reset}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#f2f2f2] text-[#444]"
        style={{
          opacity: Math.min(1, offset / TRIGGER_PX),
          transform: `translateY(-50%) scale(${0.6 + 0.4 * Math.min(1, offset / TRIGGER_PX)})`,
        }}
      >
        <ArrowTurnBackwardIcon size={16} strokeWidth={1.8} />
      </span>
      <div
        style={{
          transform: `translateX(${offset}px)`,
          transition: offset === 0 ? "transform 200ms ease-out" : "none",
        }}
      >
        {children}
      </div>
    </div>
  );
}
