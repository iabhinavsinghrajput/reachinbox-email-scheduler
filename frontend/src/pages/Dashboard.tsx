import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import Header from "../components/Header";
import EmailTable from "../components/EmailTable";
import ComposeModal from "../components/ComposeModal";
import type { Email, Sender, User } from "../types";

type Tab = "scheduled" | "sent";

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("scheduled");
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [senders, setSenders] = useState<Sender[]>([]);
  const [composeOpen, setComposeOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  // User type karna band kare, uske 400 ms baad hi search chale
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query.trim()), 400);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (user) api.senders().then(setSenders).catch(() => setSenders([]));
  }, [user]);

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

  // Scheduled tab: SCHEDULED aur PROCESSING; Sent tab: SENT aur FAILED
  const scheduled = emails.filter((e) => e.status === "SCHEDULED" || e.status === "PROCESSING");
  const sent = emails
    .filter((e) => e.status === "SENT" || e.status === "FAILED")
    .sort((a, b) => (b.sentAt ?? b.scheduledAt).localeCompare(a.sentAt ?? a.scheduledAt));

  const tabClass = (t: Tab) =>
    `px-4 py-2 text-sm font-medium border-b-2 ${
      tab === t ? "border-green-600 text-green-700" : "border-transparent text-gray-500 hover:text-gray-700"
    }`;

  return (
    <div className="min-h-screen bg-gray-50">
      <Header user={user} onLogout={handleLogout} />

      <main className="mx-auto max-w-5xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex gap-2 border-b">
            <button className={tabClass("scheduled")} onClick={() => setTab("scheduled")}>
              Scheduled Emails ({scheduled.length})
            </button>
            <button className={tabClass("sent")} onClick={() => setTab("sent")}>
              Sent Emails ({sent.length})
            </button>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="http://localhost:4000/api/slack/connect"
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50"
            >
              Connect Slack
            </a>
            <button
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
              onClick={() => setComposeOpen(true)}
            >
              Compose New Email
            </button>
          </div>
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by subject, body or recipient..."
          className="mb-3 w-full rounded-lg border bg-white px-3 py-2 text-sm focus:border-green-600 focus:outline-none"
        />

        {error && <p className="mb-3 rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}

        <div className="rounded-xl bg-white shadow-sm">
          {tab === "scheduled" ? (
            <EmailTable
              emails={scheduled}
              loading={loading}
              timeLabel="Scheduled time"
              getTime={(e) => e.scheduledAt}
              emptyTitle={debouncedQuery ? "No matching scheduled emails" : "No scheduled emails"}
              emptyHint={debouncedQuery ? undefined : "Click Compose New Email to schedule one."}
            />
          ) : (
            <EmailTable
              emails={sent}
              loading={loading}
              timeLabel="Sent time"
              getTime={(e) => e.sentAt}
              emptyTitle={debouncedQuery ? "No matching sent emails" : "No sent emails yet"}
            />
          )}
        </div>
      </main>

      {composeOpen && (
        <ComposeModal
          senders={senders}
          onClose={() => setComposeOpen(false)}
          onScheduled={() => load(true)}
        />
      )}
    </div>
  );
}