import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../api/client";
import type { User } from "../types";
import Logo from "./Logo";
import { ChevronDownIcon, ClockIcon, LogoutIcon, SendIcon, SlackIcon } from "./Icons";

export type Tab = "scheduled" | "sent";

interface Props {
  user: User;
  tab: Tab;
  onTabChange: (t: Tab) => void;
  scheduledCount: number;
  sentCount: number;
  onLogout: () => void;
}

export default function Sidebar({ user, tab, onTabChange, scheduledCount, sentCount, onLogout }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Bahar click karne par dropdown band
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const navClass = (t: Tab) =>
    `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
      tab === t ? "bg-brand-soft font-semibold text-gray-900" : "text-gray-700 hover:bg-gray-50"
    }`;

  return (
    <aside className="flex w-56 shrink-0 flex-col gap-4 border-r border-gray-100 p-4">
      <Logo />

      <div ref={menuRef} className="relative">
        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="flex w-full items-center gap-2 rounded-xl bg-surface p-2 text-left"
        >
          {user.avatar ? (
            <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
              {user.name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-xs font-medium">{user.name}</span>
            <span className="block truncate text-[10px] text-gray-500">{user.email}</span>
          </span>
          <ChevronDownIcon className="h-4 w-4 shrink-0 text-gray-400" />
        </button>

        {menuOpen && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-gray-100 bg-white p-1 shadow-lg">
            <button
              onClick={onLogout}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              <LogoutIcon /> Logout
            </button>
          </div>
        )}
      </div>

      <Link
        to="/compose"
        className="rounded-full border border-brand py-1.5 text-center text-sm font-medium text-brand hover:bg-brand-soft"
      >
        Compose
      </Link>

      <nav className="flex flex-col gap-1">
        <p className="px-3 text-[10px] font-medium uppercase tracking-wide text-gray-400">Core</p>
        <button className={navClass("scheduled")} onClick={() => onTabChange("scheduled")}>
          <ClockIcon />
          <span className="flex-1 text-left">Scheduled</span>
          <span className="text-xs font-normal text-gray-500">{scheduledCount}</span>
        </button>
        <button className={navClass("sent")} onClick={() => onTabChange("sent")}>
          <SendIcon />
          <span className="flex-1 text-left">Sent</span>
          <span className="text-xs font-normal text-gray-500">{sentCount}</span>
        </button>
        {user.slackConnected ? (
          <div className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700">
            <SlackIcon />
            <span className="flex-1">Slack connected</span>
            <span className="h-2 w-2 rounded-full bg-brand" />
          </div>
        ) : (
          <a
            href={`${API_URL}/api/slack/connect`}
            className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <SlackIcon /> Connect Slack
          </a>
        )}
      </nav>
    </aside>
  );
}
