import { useState } from "react";
import { api } from "../api/client";
import type { Sender } from "../types";
import { parseEmails } from "../utils/parseEmails";
import Modal from "./Modal";
import Field, { inputClass } from "./Field";

interface Props {
  senders: Sender[];
  onClose: () => void;
  onScheduled: () => void;
}

// datetime-local input ke liye "YYYY-MM-DDTHH:mm" (local time)
function localInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ComposeModal({ senders, onClose, onScheduled }: Props) {
  const [senderId, setSenderId] = useState(senders[0]?.id ?? "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [startTime, setStartTime] = useState(localInputValue(new Date(Date.now() + 60_000)));
  const [delaySeconds, setDelaySeconds] = useState(5);
  const [hourlyLimit, setHourlyLimit] = useState(100);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setRecipients(parseEmails(await file.text()));
  };

  const handleSubmit = async () => {
    setError("");
    if (!senderId) return setError("No sender available");
    if (!subject.trim() || !body.trim()) return setError("Subject and body are required");
    if (recipients.length === 0) return setError("Upload a file with at least one email address");
    if (recipients.length > 1000) return setError("Maximum 1000 recipients per schedule");

    setSubmitting(true);
    try {
      await api.schedule({
        senderId,
        subject,
        body,
        recipients,
        startTime: new Date(startTime).toISOString(),
        delayBetweenSeconds: delaySeconds,
        hourlyLimit,
      });
      onScheduled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Compose New Email" onClose={onClose}>
      <Field label="Send from">
        <select className={inputClass} value={senderId} onChange={(e) => setSenderId(e.target.value)}>
          {senders.map((s) => (
            <option key={s.id} value={s.id}>
              {s.email}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Subject">
        <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>

      <Field label="Body">
        <textarea className={inputClass} rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>

      <Field label="Leads file (CSV or text)">
        <input
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="text-sm"
        />
        {fileName && (
          <p className="mt-1 text-sm text-green-700">
            {fileName}: {recipients.length} email address{recipients.length === 1 ? "" : "es"} detected
          </p>
        )}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Start time">
          <input
            type="datetime-local"
            className={inputClass}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </Field>
        <Field label="Delay between emails (sec)">
          <input
            type="number"
            min={0}
            className={inputClass}
            value={delaySeconds}
            onChange={(e) => setDelaySeconds(Number(e.target.value))}
          />
        </Field>
      </div>

      <Field label="Hourly limit (emails/hour)">
        <input
          type="number"
          min={1}
          className={inputClass}
          value={hourlyLimit}
          onChange={(e) => setHourlyLimit(Number(e.target.value))}
        />
      </Field>

      {error && <p className="mb-3 rounded bg-red-50 p-2 text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50">
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-60"
        >
          {submitting ? "Scheduling..." : "Schedule"}
        </button>
      </div>
    </Modal>
  );
}