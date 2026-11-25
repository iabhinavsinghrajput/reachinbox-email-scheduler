import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Attachment, Sender } from "../types";
import { parseEmails } from "../utils/parseEmails";
import SendLaterPopup from "../components/SendLaterPopup";
import { BackIcon, ChevronDownIcon, ClockIcon, PaperclipIcon, UploadIcon } from "../components/Icons";

const MAX_RECIPIENTS = 1000;
const VISIBLE_CHIPS = 3;
const MAX_FILES = 5;
const MAX_TOTAL_BYTES = 5 * 1024 * 1024; // backend ka bhi yehi limit hai

export default function Compose() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const attachRef = useRef<HTMLInputElement>(null);

  const [ready, setReady] = useState(false);
  const [senders, setSenders] = useState<Sender[]>([]);
  const [senderId, setSenderId] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [toInput, setToInput] = useState("");
  const [showAllChips, setShowAllChips] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [delaySeconds, setDelaySeconds] = useState(5);
  const [hourlyLimit, setHourlyLimit] = useState(100);
  const [sendAt, setSendAt] = useState<Date | null>(null); // null = abhi bhejo
  const [popupOpen, setPopupOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [attachments, setAttachments] = useState<(Attachment & { size: number })[]>([]);

  // Login check + senders ek saath
  useEffect(() => {
    Promise.all([api.me(), api.senders()])
      .then(([, s]) => {
        setSenders(s);
        setSenderId(s[0]?.id ?? "");
        setReady(true);
      })
      .catch(() => (window.location.href = "/"));
  }, []);

  const addRecipients = (text: string) => {
    const found = parseEmails(text);
    if (found.length === 0) return;
    setRecipients((prev) => [...new Set([...prev, ...found])]);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    addRecipients(await file.text());
    if (fileRef.current) fileRef.current.value = ""; // same file dobara chun sake
  };

  const readAsBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
      reader.onerror = () => reject(new Error(`${file.name} read nahi ho paayi`));
      reader.readAsDataURL(file);
    });

  const handleAttach = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (attachRef.current) attachRef.current.value = "";
    if (files.length === 0) return;
    setError("");

    if (attachments.length + files.length > MAX_FILES) {
      return setError(`Maximum ${MAX_FILES} attachments allowed`);
    }
    const total = attachments.reduce((s, a) => s + a.size, 0) + files.reduce((s, f) => s + f.size, 0);
    if (total > MAX_TOTAL_BYTES) return setError("Attachments total 5MB se zyada nahi ho sakte");

    try {
      const added = await Promise.all(
        files.map(async (f) => ({ name: f.name, type: f.type, size: f.size, data: await readAsBase64(f) }))
      );
      setAttachments((prev) => [...prev, ...added]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Attachment add nahi hua");
    }
  };

  const commitTyped = () => {
    addRecipients(toInput);
    setToInput("");
  };

  const handleToKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "," || e.key === " ") {
      e.preventDefault();
      commitTyped();
    } else if (e.key === "Backspace" && toInput === "") {
      setRecipients((prev) => prev.slice(0, -1));
    }
  };

  const handleSubmit = async () => {
    setError("");
    if (!senderId) return setError("No sender available");
    if (!subject.trim() || !body.trim()) return setError("Subject and body are required");
    if (recipients.length === 0) return setError("Add at least one recipient or upload a list");
    if (recipients.length > MAX_RECIPIENTS) return setError(`Maximum ${MAX_RECIPIENTS} recipients per schedule`);
    if (delaySeconds < 0 || hourlyLimit < 1) return setError("Delay must be 0 or more and hourly limit at least 1");

    setSubmitting(true);
    try {
      // "Send" = abhi (thoda sa aage), "Send Later" = chosen time
      const start = sendAt ?? new Date(Date.now() + 2000);
      await api.schedule({
        senderId,
        subject,
        body,
        recipients,
        startTime: start.toISOString(),
        delayBetweenSeconds: delaySeconds,
        hourlyLimit,
        attachments: attachments.map(({ name, type, data }) => ({ name, type, data })),
      });
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule");
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready) return <p className="p-8">Loading...</p>;

  const visible = showAllChips ? recipients : recipients.slice(0, VISIBLE_CHIPS);
  const hidden = recipients.length - visible.length;
  const smallBox = "w-16 rounded-md bg-surface px-2 py-1.5 text-center text-xs outline-none focus:ring-1 focus:ring-brand";

  return (
    <div className="min-h-screen bg-white">
      <header className="flex items-center gap-3 px-6 py-4">
        <button onClick={() => navigate("/dashboard")} title="Back" className="text-gray-800 hover:text-black">
          <BackIcon className="h-5 w-5" />
        </button>
        <h1 className="flex-1 text-lg font-medium">Compose New Email</h1>

        <div className="relative flex items-center gap-3">
          <button
            onClick={() => attachRef.current?.click()}
            title="Attach files"
            className={`relative ${attachments.length > 0 ? "text-brand" : "text-gray-500 hover:text-gray-900"}`}
          >
            <PaperclipIcon className="h-5 w-5" />
            {attachments.length > 0 && (
              <span className="absolute -right-2 -top-2 text-[10px] font-medium">{attachments.length}</span>
            )}
          </button>
          <input
            ref={attachRef}
            type="file"
            multiple
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => handleAttach(e.target.files)}
          />
          <button
            onClick={() => setPopupOpen((o) => !o)}
            title={sendAt ? `Scheduled: ${sendAt.toLocaleString()}` : "Send later"}
            className={sendAt ? "text-brand" : "text-gray-500 hover:text-gray-900"}
          >
            <ClockIcon className="h-5 w-5" />
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="rounded-full border border-brand px-4 py-1 text-xs font-medium text-brand hover:bg-brand-soft disabled:opacity-60"
          >
            {submitting ? "Sending..." : sendAt ? "Send Later" : "Send"}
          </button>

          {popupOpen && (
            <SendLaterPopup
              value={sendAt}
              onCancel={() => setPopupOpen(false)}
              onDone={(d) => {
                setSendAt(d);
                setPopupOpen(false);
              }}
            />
          )}
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-6 pb-10 text-xs">
        {sendAt && (
          <p className="mb-3 rounded-lg bg-brand-soft px-3 py-2 text-brand-dark">
            Will be sent on {sendAt.toLocaleString()}
          </p>
        )}

        {/* From */}
        <div className="flex items-center gap-4 py-2">
          <span className="w-12 text-gray-600">From</span>
          <div className="relative">
            <select
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="appearance-none rounded-lg bg-surface py-1.5 pl-3 pr-8 text-xs outline-none"
            >
              {senders.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.email}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          </div>
        </div>

        {/* To */}
        <div className="flex items-center gap-4 border-b border-gray-100 py-2">
          <span className="w-12 text-gray-600">To</span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {visible.map((r) => (
              <button
                key={r}
                title="Click to remove"
                onClick={() => setRecipients((prev) => prev.filter((x) => x !== r))}
                className="rounded-full border border-brand bg-brand-soft px-2 py-0.5 text-[11px] hover:bg-red-50"
              >
                {r}
              </button>
            ))}
            {hidden > 0 && (
              <button
                onClick={() => setShowAllChips(true)}
                className="rounded-full border border-brand bg-brand-soft px-2 py-0.5 text-[11px]"
              >
                +{hidden}
              </button>
            )}
            <input
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              onKeyDown={handleToKey}
              onBlur={commitTyped}
              placeholder={recipients.length === 0 ? "recipient@example.com" : ""}
              className="min-w-32 flex-1 bg-transparent py-1 outline-none placeholder:text-gray-400"
            />
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex shrink-0 items-center gap-1.5 text-brand hover:text-brand-dark"
          >
            <UploadIcon /> Upload List
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>

        {/* Subject */}
        <div className="flex items-center gap-4 border-b border-gray-100 py-2">
          <span className="w-12 text-gray-600">Subject</span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="flex-1 bg-transparent py-1 outline-none placeholder:text-gray-400"
          />
        </div>

        {/* Delay + hourly limit */}
        <div className="flex items-center gap-4 py-3">
          <label className="flex items-center gap-2 text-gray-600">
            Delay between 2 emails (sec)
            <input
              type="number"
              min={0}
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(Number(e.target.value))}
              className={smallBox}
            />
          </label>
          <label className="flex items-center gap-2 text-gray-600">
            Hourly Limit
            <input
              type="number"
              min={1}
              value={hourlyLimit}
              onChange={(e) => setHourlyLimit(Number(e.target.value))}
              className={smallBox}
            />
          </label>
        </div>

        {/* Body: plain textarea (rich-text toolbar abhi nahi hai) */}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Type Your Reply..."
          rows={16}
          className="w-full resize-none rounded-xl bg-surface p-4 text-sm outline-none placeholder:text-gray-400"
        />

        {attachments.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3">
            {attachments.map((a, i) => (
              <div key={`${a.name}-${i}`} className="relative">
                {a.type.startsWith("image/") ? (
                  <img
                    src={`data:${a.type};base64,${a.data}`}
                    alt={a.name}
                    className="h-28 w-40 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-28 w-40 items-center justify-center rounded-lg bg-surface px-3 text-center text-[11px] text-gray-600 break-all">
                    {a.name}
                  </div>
                )}
                <button
                  onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                  title="Remove"
                  className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
