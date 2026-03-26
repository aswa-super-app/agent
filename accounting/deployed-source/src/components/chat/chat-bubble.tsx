"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import ChatPanel from "@/components/chat/chat-panel";

/**
 * Floating chat bubble — appears on every dashboard page.
 * Collapsed: small round button in bottom-right.
 * Expanded: chat panel in a fixed overlay at bottom-right.
 * Auto-hides on /dashboard/chat (full page version takes over).
 */
export default function ChatBubble() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Don't render on the full chat page
  const isChatPage = pathname === "/dashboard/chat";

  // Close bubble when navigating to chat page
  useEffect(() => {
    if (isChatPage) setOpen(false);
  }, [isChatPage]);

  if (isChatPage) return null;

  return (
    <>
      {/* Expanded panel */}
      {open && (
        <div
          className="fixed bottom-20 right-4 z-50 flex flex-col
            w-[380px] h-[520px] rounded-xl shadow-2xl overflow-hidden
            border border-[var(--color-border)]
            bg-[var(--color-surface)]
            sm:w-[420px] sm:h-[560px]"
        >
          {/* Header bar */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                ASWA Agent
              </span>
              <span className="w-2 h-2 rounded-full bg-green-500" />
            </div>
            <div className="flex gap-1">
              {/* Open full page */}
              <a
                href="/dashboard/chat"
                className="p-1 rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-tertiary)] transition-colors"
                title="Open full chat"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </a>
              {/* Minimize */}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-tertiary)] transition-colors"
                title="Minimize"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>
            </div>
          </div>
          {/* Chat content */}
          <ChatPanel compact className="flex-1 min-h-0 px-3 pb-3" />
        </div>
      )}

      {/* Floating button */}
      <button
        onClick={() => setOpen(!open)}
        className="fixed bottom-4 right-4 z-50 w-14 h-14 rounded-full shadow-lg
          flex items-center justify-center
          bg-[var(--color-primary)] text-white
          hover:opacity-90 transition-all
          focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2"
        title={open ? "Close chat" : "Open ASWA Agent"}
      >
        {open ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        )}
      </button>
    </>
  );
}
