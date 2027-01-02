"use client";

import { useState } from "react";
import { Cancel01Icon, Delete01Icon, PlayIcon, SentIcon } from "hugeicons-react";
import { formatDuration, type PickedMedia } from "@/lib/chatMedia";

/** Full-screen preview of picked photos and videos, each with its own caption. */
export default function MediaComposer({
  items,
  onChange,
  onSend,
  onClose,
}: {
  items: PickedMedia[];
  onChange: (items: PickedMedia[]) => void;
  onSend: () => void;
  onClose: () => void;
}) {
  const [activeKey, setActiveKey] = useState(items[0]?.key);
  const active = items.find((item) => item.key === activeKey) ?? items[0];
  if (!active) return null;

  const setCaption = (caption: string) =>
    onChange(items.map((item) => (item.key === active.key ? { ...item, caption } : item)));

  const remove = (key: string) => {
    const next = items.filter((item) => item.key !== key);
    const removed = items.find((item) => item.key === key);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    if (next.length === 0) {
      onClose();
      return;
    }
    if (key === active.key) setActiveKey(next[0].key);
    onChange(next);
  };

  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Preview before sending">
      <div className="flex h-[60px] shrink-0 items-center justify-between px-4" style={{ marginTop: "env(safe-area-inset-top)" }}>
        <button type="button" onClick={onClose} aria-label="Cancel" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
          <Cancel01Icon size={22} strokeWidth={1.8} />
        </button>
        <button type="button" onClick={() => remove(active.key)} aria-label="Remove this item" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
          <Delete01Icon size={20} strokeWidth={1.8} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-3">
        {active.type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={active.previewUrl} alt="" className="max-h-full max-w-full rounded-[12px] object-contain" />
        ) : (
          <video key={active.key} src={active.previewUrl} controls playsInline className="max-h-full max-w-full rounded-[12px]" />
        )}
      </div>

      {items.length > 1 && (
        <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 pt-3">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveKey(item.key)}
              className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border-2 ${item.key === active.key ? "border-[#4caf50]" : "border-transparent"}`}
            >
              {item.type === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-zinc-800">
                  <PlayIcon size={18} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="flex shrink-0 items-center gap-3 px-4 pt-3" style={{ paddingBottom: "calc(14px + env(safe-area-inset-bottom))" }}>
        <div className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-white/10 px-4">
          <input
            value={active.caption}
            onChange={(e) => setCaption(e.target.value.slice(0, 1000))}
            placeholder={active.type === "video" ? `Add a caption${active.duration ? ` · ${formatDuration(active.duration)}` : ""}` : "Add a caption"}
            className="w-full bg-transparent text-[16px] text-white outline-none placeholder:text-white/50"
          />
        </div>
        <button
          type="button"
          onClick={onSend}
          aria-label={`Send ${items.length} ${items.length === 1 ? "item" : "items"}`}
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-black bg-[#008000] text-white shadow-[0_3px_0_#000] active:translate-y-0.5"
        >
          <SentIcon size={20} />
          {items.length > 1 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-semibold text-black">
              {items.length}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
