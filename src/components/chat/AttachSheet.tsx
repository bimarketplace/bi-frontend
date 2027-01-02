"use client";

import { useRef } from "react";
import { Camera01Icon, Image01Icon, Video01Icon } from "hugeicons-react";

/** The "+" menu in chat: take a photo, record a video, or pick from the gallery. */
export default function AttachSheet({
  onPick,
  onClose,
}: {
  onPick: (files: File[]) => void;
  onClose: () => void;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  const handleFiles = (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (files.length > 0) onPick(files);
  };

  const options = [
    { label: "Take photo", Icon: Camera01Icon, input: photoInput },
    { label: "Record video", Icon: Video01Icon, input: videoInput },
    { label: "Photos & videos", Icon: Image01Icon, input: galleryInput },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="Send a photo or video">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/40 animate-in fade-in duration-200" />
      <div
        className="relative w-full max-w-[480px] rounded-t-[28px] bg-white px-5 pt-3 animate-in slide-in-from-bottom duration-300 sm:mb-6 sm:rounded-[28px]"
        style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#e2e2e2] sm:hidden" />
        <h2 className="text-center text-[18px] font-semibold text-black">Send a photo or video</h2>
        <p className="mt-1 text-center text-[13px] text-[#777]">Videos up to 60 seconds. Up to 5 at a time.</p>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {options.map(({ label, Icon, input }) => (
            <button
              key={label}
              type="button"
              onClick={() => input.current?.click()}
              className="flex flex-col items-center gap-2 rounded-[20px] border border-[#e2e2e2] bg-[#fafafa] px-2 py-4 text-[13px] font-medium text-[#333] active:bg-[#f0f0f0]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#eef7ee] text-[#008000]">
                <Icon size={22} strokeWidth={1.8} />
              </span>
              {label}
            </button>
          ))}
        </div>
        <input ref={photoInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        <input ref={videoInput} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        <input ref={galleryInput} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      </div>
    </div>
  );
}
