import { useState } from "react";
import { CalendarIcon } from "./Icons";

interface Props {
  value: Date | null;
  onCancel: () => void;
  onDone: (d: Date | null) => void;
}

const pad = (n: number) => String(n).padStart(2, "0");

// datetime-local input ke liye "YYYY-MM-DDTHH:mm" (local time)
function toInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function tomorrowAt(hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, 0, 0, 0);
  return d;
}

const PRESETS = [
  { label: "Tomorrow", hour: 9 },
  { label: "Tomorrow, 10:00 AM", hour: 10 },
  { label: "Tomorrow, 11:00 AM", hour: 11 },
  { label: "Tomorrow, 3:00 PM", hour: 15 },
];

export default function SendLaterPopup({ value, onCancel, onDone }: Props) {
  const [picked, setPicked] = useState<string>(value ? toInput(value) : "");

  const handleDone = () => onDone(picked ? new Date(picked) : null);

  return (
    <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-gray-100 bg-white p-4 shadow-xl">
      <p className="mb-3 text-sm font-semibold">Send Later</p>

      <label className="mb-3 flex items-center gap-2 border-b border-gray-200 pb-1 text-xs text-gray-500">
        <input
          type="datetime-local"
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
        <CalendarIcon className="h-3.5 w-3.5" />
      </label>

      <ul className="mb-6 space-y-0.5">
        {PRESETS.map((p) => {
          const val = toInput(tomorrowAt(p.hour));
          return (
            <li key={p.label}>
              <button
                onClick={() => setPicked(val)}
                className={`w-full rounded px-1 py-1.5 text-left text-xs hover:bg-gray-50 ${
                  picked === val ? "bg-brand-soft font-medium" : "text-gray-700"
                }`}
              >
                {p.label}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-end gap-3">
        <button onClick={onCancel} className="text-xs font-medium text-gray-700 hover:text-gray-900">
          Cancel
        </button>
        <button
          onClick={handleDone}
          className="rounded-full border border-brand px-4 py-1 text-xs font-medium text-brand hover:bg-brand-soft"
        >
          Done
        </button>
      </div>
    </div>
  );
}
