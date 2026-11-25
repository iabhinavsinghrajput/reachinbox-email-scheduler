import type { Email } from "../types";
import StatusBadge from "./StatusBadge";
import Spinner from "./Spinner";
import EmptyState from "./EmptyState";

interface Props {
  emails: Email[];
  loading: boolean;
  timeLabel: string;
  getTime: (e: Email) => string | null;
  emptyTitle: string;
  emptyHint?: string;
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "-");

export default function EmailTable({ emails, loading, timeLabel, getTime, emptyTitle, emptyHint }: Props) {
  if (loading) return <Spinner />;
  if (emails.length === 0) return <EmptyState title={emptyTitle} hint={emptyHint} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-gray-500">
          <tr>
            <th className="px-4 py-3 font-medium">Email</th>
            <th className="px-4 py-3 font-medium">Subject</th>
            <th className="px-4 py-3 font-medium">{timeLabel}</th>
            <th className="px-4 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {emails.map((e) => (
            <tr key={e.id} className="border-b last:border-0">
              <td className="px-4 py-3">{e.toEmail}</td>
              <td className="px-4 py-3">{e.subject}</td>
              <td className="px-4 py-3">{fmt(getTime(e))}</td>
              <td className="px-4 py-3" title={e.error ?? undefined}>
                <StatusBadge status={e.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}