"use client";

import { useEffect, useState } from "react";
import { ArrowLeft02Icon, Cancel01Icon } from "hugeicons-react";

const REPORT_REASONS = [
  "Suspected fraud or scam attempt",
  "Asked to pay outside BI Escrow",
  "Counterfeit or misleading product",
  "Abusive or inappropriate behavior",
  "Other",
] as const;

const NOTES_LIMIT = 500;

interface ReportIssueSheetProps {
  vendorName: string;
  isSubmitting: boolean;
  onClose: () => void;
  /** Receives the text sent to the backend as the dispute reason. */
  onSubmit: (reason: string) => void;
}

export default function ReportIssueSheet({ vendorName, isSubmitting, onClose, onSubmit }: ReportIssueSheetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setIsOpen(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    setIsOpen(false);
    setTimeout(onClose, 300);
  };

  const submit = () => {
    if (!reason || isSubmitting) return;
    const trimmed = notes.trim();
    onSubmit(trimmed ? `${reason}\n\n${trimmed}` : reason);
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-end sm:items-stretch sm:justify-end">
      <div
        className={`absolute inset-0 hidden bg-black/30 backdrop-blur-sm transition-opacity duration-300 sm:block ${isOpen ? "opacity-100" : "opacity-0"}`}
        onClick={close}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-vendor-title"
        className={`relative flex h-[100dvh] w-full flex-col bg-white pt-[env(safe-area-inset-top)] shadow-2xl transition-transform duration-300 ease-out sm:h-full sm:w-[400px] sm:pt-0 ${isOpen ? "translate-y-0 sm:translate-x-0" : "translate-y-full sm:translate-x-full"}`}
      >
        <header className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#e5e5e5] px-5">
          <div className="flex items-center gap-3">
            <button type="button" onClick={close} aria-label="Back" className="text-black sm:hidden">
              <ArrowLeft02Icon size={18} strokeWidth={1.8} />
            </button>
            <h2 id="report-vendor-title" className="text-[20px] font-semibold text-black">Report Vendor</h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="hidden rounded-full bg-gray-50 p-2 text-gray-900 hover:bg-gray-100 sm:block"
          >
            <Cancel01Icon size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          <section className="border-b border-[#e5e5e5] px-5 py-5">
            <h3 className="text-[17px] font-semibold text-black">Reporting</h3>
            <div className="mt-3 flex items-center gap-3 rounded-full border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[11px]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e8f5e8] text-[13px] font-semibold uppercase text-[#008000]">
                {vendorName.charAt(0)}
              </span>
              <span className="truncate text-[14px] text-[#444]">{vendorName}</span>
            </div>
          </section>

          <section className="border-b border-[#e5e5e5] px-5 py-5">
            <h3 className="text-[17px] font-semibold text-black">Reason for Report</h3>
            <div role="radiogroup" aria-label="Reason for report" className="mt-3 rounded-[20px] border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-1">
              {REPORT_REASONS.map((option) => {
                const isSelected = reason === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setReason(option)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left text-[14px] text-[#444]"
                  >
                    {option}
                    <span
                      aria-hidden="true"
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border ${isSelected ? "border-[#008000]" : "border-[#333]"}`}
                    >
                      {isSelected && <span className="h-[10px] w-[10px] rounded-full bg-[#008000]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="px-5 py-5">
            <h3 className="text-[17px] font-semibold text-black">
              Additional Notes <span className="text-[13px] font-normal text-[#888]">(Optional)</span>
            </h3>
            <textarea
              aria-label="Additional notes"
              value={notes}
              maxLength={NOTES_LIMIT}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Describe what happened..."
              rows={5}
              className="mt-3 w-full resize-none rounded-[28px] border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[13px] text-[14px] text-[#444] outline-none focus:border-[#008000]"
            />
            <p className="mt-1 text-right text-[11px] text-[#aaa]">
              {notes.length}/{NOTES_LIMIT}
            </p>
            <p className="mt-2 text-[12px] leading-5 text-[#888]">
              Your payment stays in escrow while we review the report. The vendor is not paid until it is resolved.
            </p>
          </section>
        </div>

        <footer className="shrink-0 border-t border-[#e5e5e5] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-4">
          <button
            type="button"
            onClick={submit}
            disabled={!reason || isSubmitting}
            className="h-[52px] w-full rounded-full border border-black bg-[#008000] text-[15px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-50"
          >
            {isSubmitting ? "Sending report..." : "Submit Report"}
          </button>
        </footer>
      </section>
    </div>
  );
}
