import type { Email } from "../types";
import { ClockIcon, PaperclipIcon, StarIcon } from "./Icons";

// "Tue 9:15:12 AM" jaisa; 6 din se door ho to date bhi dikhao
function formatSchedule(iso: string) {
  const d = new Date(iso);
  const withinWeek = Math.abs(d.getTime() - Date.now()) < 6 * 24 * 3600 * 1000;
  return d.toLocaleString("en-US", {
    ...(withinWeek ? { weekday: "short" } : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function Badge({ email }: { email: Email }) {
  switch (email.status) {
    case "SCHEDULED":
      return (
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-badge-orange-bg px-2 py-0.5 text-[11px] font-medium text-badge-orange-text">
          <ClockIcon className="h-3 w-3" />
          {formatSchedule(email.scheduledAt)}
        </span>
      );
    case "PROCESSING":
      return (
        <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-700">
          Sending
        </span>
      );
    case "SENT":
      return (
        <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] text-gray-600">Sent</span>
      );
    case "FAILED":
      return (
        <span
          title={email.error ?? undefined}
          className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-medium text-red-700"
        >
          Failed
        </span>
      );
  }
}

export default function EmailRow({ email }: { email: Email }) {
  return (
    <div className="flex items-center gap-4 border-b border-gray-200 px-4 py-3 text-sm">
      <span className="w-44 shrink-0 truncate" title={email.toEmail}>
        To: {email.toEmail}
      </span>
      <Badge email={email} />
      <p className="min-w-0 flex-1 truncate">
        <span className="font-medium">{email.subject}</span>
        <span className="text-gray-400"> - {email.body.replace(/\s+/g, " ")}</span>
      </p>
      {email.attachmentGroupId && (
        <PaperclipIcon className="h-4 w-4 shrink-0 text-gray-400" />
      )}
      {/* Ethereal ka link: bheji hui mail yahan dikhti hai */}
      {email.status === "SENT" && email.previewUrl && (
        <a
          href={email.previewUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-full border border-brand px-3 py-0.5 text-[11px] font-medium text-brand hover:bg-brand-soft"
        >
          Preview
        </a>
      )}
      {/* Star sirf design ke liye hai, kaam nahi karta */}
      <StarIcon className="h-4 w-4 shrink-0 text-gray-300" />
    </div>
  );
}