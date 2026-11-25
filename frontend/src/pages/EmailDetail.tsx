import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import Spinner from "../components/Spinner";
import { BackIcon } from "../components/Icons";
import type { Email } from "../types";

const STATUS_TEXT: Record<Email["status"], string> = {
  SCHEDULED: "Scheduled",
  PROCESSING: "Sending",
  SENT: "Sent",
  FAILED: "Failed",
};

export default function EmailDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState<Email | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Alag "get by id" API nahi hai, isliye list mein se dhoondh lete hain
  useEffect(() => {
    api
      .emails()
      .then((all) => {
        const found = all.find((e) => e.id === id);
        if (found) setEmail(found);
        else setError("Email not found");
      })
      .catch((err) => {
        if (err instanceof Error && err.message.toLowerCase().includes("unauth")) {
          window.location.href = "/";
        } else {
          setError(err instanceof Error ? err.message : "Failed to load email");
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  const when = email ? new Date(email.sentAt ?? email.scheduledAt) : null;
  const senderName = email ? email.sender.email.split("@")[0] : "";

  return (
    <div className="min-h-screen bg-white">
      <header className="flex items-center gap-3 px-6 py-4">
        <button onClick={() => navigate("/dashboard")} title="Back" className="text-gray-800 hover:text-black">
          <BackIcon className="h-5 w-5" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-medium">{email?.subject ?? ""}</h1>
      </header>

      {loading && <Spinner />}
      {error && (
        <div className="mx-auto max-w-3xl px-6">
          <p className="rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>
          <Link to="/dashboard" className="mt-3 inline-block text-sm text-brand underline">
            Back to dashboard
          </Link>
        </div>
      )}

      {email && when && (
        <div className="mx-auto max-w-3xl px-6 pb-10">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
              {senderName.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 text-xs leading-tight">
              <p className="truncate">
                <span className="text-sm font-semibold">{senderName}</span>{" "}
                <span className="text-gray-500">&lt;{email.sender.email}&gt;</span>
              </p>
              <p className="mt-1 truncate text-gray-500">to {email.toEmail}</p>
            </div>
            <div className="shrink-0 text-right text-xs text-gray-500">
              <p>
                {STATUS_TEXT[email.status]} ·{" "}
                {when.toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
            </div>
          </div>

          {email.status === "FAILED" && email.error && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">Failed: {email.error}</p>
          )}

          <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-gray-900">{email.body}</div>
        </div>
      )}
    </div>
  );
}
