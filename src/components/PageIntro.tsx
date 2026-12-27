"use client";
import { useEffect, useState } from "react";
import { isPageIntroDismissed, dismissPageIntro } from "@/lib/pageIntro";

interface Props {
  pageKey: string;
  icon: string;
  title: string;
  what: string;
  action: string;
}

export default function PageIntro({ pageKey, icon, title, what, action }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isPageIntroDismissed(pageKey)) setVisible(true);
  }, [pageKey]);

  function handleDismiss() {
    dismissPageIntro(pageKey);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="bg-app-card border border-app-border border-l-2 border-l-gold rounded-lg p-3 flex justify-between items-start gap-3">
      <div className="text-sm">
        <div className="font-medium mb-1">{icon} {title}</div>
        <div className="text-neutral-300 text-xs">{what}</div>
        <div className="text-neutral-200 text-xs mt-1.5">
          <span className="font-semibold">First step:</span> {action}
        </div>
      </div>
      <button
        onClick={handleDismiss}
        className="text-xs text-neutral-400 hover:text-neutral-200 whitespace-nowrap shrink-0"
      >
        Got it ×
      </button>
    </div>
  );
}