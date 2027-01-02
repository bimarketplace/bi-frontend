"use client";

import { ArrowLeft02Icon } from "hugeicons-react";
import type { MessageAttachment } from "@/lib/chat";

/** Full-screen photo or video, opened by tapping it in the chat. */
export default function MediaViewer({
  attachment,
  caption,
  title,
  onClose,
}: {
  attachment: MessageAttachment;
  caption?: string;
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex h-[60px] shrink-0 items-center gap-3 px-4" style={{ marginTop: "env(safe-area-inset-top)" }}>
        <button type="button" onClick={onClose} aria-label="Back to chat" className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
          <ArrowLeft02Icon size={20} strokeWidth={1.8} />
        </button>
        <p className="truncate text-[15px] font-medium">{title}</p>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        {attachment.type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={attachment.url} alt={caption || "Photo"} className="max-h-full max-w-full object-contain" />
        ) : (
          <video src={attachment.url} poster={attachment.thumbnail_url} controls autoPlay playsInline className="max-h-full max-w-full" />
        )}
      </div>
      {caption && (
        <p className="shrink-0 px-5 pt-3 text-center text-[15px] leading-snug text-white/90" style={{ paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}>
          {caption}
        </p>
      )}
    </div>
  );
}
