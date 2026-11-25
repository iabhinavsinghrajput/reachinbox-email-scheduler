import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import Sidebar, { type Tab } from "../components/Sidebar";
import EmailRow from "../components/EmailRow";
import Spinner from "../components/Spinner";
import EmptyState from "../components/EmptyState";
import { FilterIcon, RefreshIcon, SearchIcon } from "../components/Icons";
import type { Email, User } from "../types";

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("scheduled");
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  // User type karna band kare, uske 400 ms baad hi search chale
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query.trim()), 400);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    api.me().then(setUser).catch(() => (window.location.href = "/"));
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        // Search ho to Elasticsearch se, nahi to normal list
        const all = debouncedQuery ? await api.search(debouncedQuery) : await api.emails();
        setEmails(all);
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load emails");
      } finally {
        setLoading(false);
      }
    },
    [debouncedQuery]
  );

  useEffect(() => {
    if (!user) return;
    load();
    const id = setInterval(() => load(true), 5000); // har 5 second mein refresh
    return () => clearInterval(id);
  }, [user, load]);

  const handleLogout = async () => {
    await api.logout();
    window.location.href = "/";
  };

  if (!user) return <p className="p-8">Loading...</p>;

  // Scheduled: SCHEDULED aur PROCESSING; Sent: SENT aur FAILED
  const scheduled = emails.filter((e) => e.status === "SCHEDULED" || e.status === "PROCESSING");
  const sent = emails
    .filter((e) => e.status === "SENT" || e.status === "FAILED")
    .sort((a, b) => (b.sentAt ?? b.scheduledAt).localeCompare(a.sentAt ?? a.scheduledAt));
  const list = tab === "scheduled" ? scheduled : sent;

  return (
    <div className="flex min-h-screen bg-white">
      <Sidebar
        user={user}
        tab={tab}
        onTabChange={setTab}
        scheduledCount={scheduled.length}
        sentCount={sent.length}
        onLogout={handleLogout}
      />

      <main className="min-w-0 flex-1 p-4">
        <div className="mb-3 flex items-center gap-4">
          <div className="flex flex-1 items-center gap-2 rounded-full bg-surface px-4 py-2">
            <SearchIcon className="h-4 w-4 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
            />
          </div>
          {/* Filter abhi implement nahi hai, sirf design ke liye */}
          <FilterIcon className="h-4 w-4 text-gray-300" />
          <button onClick={() => load()} title="Refresh" className="text-gray-500 hover:text-gray-900">
            <RefreshIcon />
          </button>
        </div>

        {error && <p className="mb-3 rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}

        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState
            title={
              debouncedQuery
                ? `No matching ${tab} emails`
                : tab === "scheduled"
                  ? "No scheduled emails"
                  : "No sent emails yet"
            }
            hint={!debouncedQuery && tab === "scheduled" ? "Click Compose to schedule one." : undefined}
          />
        ) : (
          list.map((e) => <EmailRow key={e.id} email={e} />)
        )}
      </main>
    </div>
  );
}
