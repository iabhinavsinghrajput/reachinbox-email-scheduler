import type { User } from "../types";

interface Props {
  user: User;
  onLogout: () => void;
}

export default function Header({ user, onLogout }: Props) {
  return (
    <header className="flex items-center justify-between border-b bg-white px-6 py-3">
      <h1 className="text-lg font-bold">ReachInbox Scheduler</h1>
      <div className="flex items-center gap-3">
        {user.avatar && (
          <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full" />
        )}
        <div className="text-right leading-tight">
          <p className="text-sm font-medium">{user.name}</p>
          <p className="text-xs text-gray-500">{user.email}</p>
        </div>
        <button
          onClick={onLogout}
          className="ml-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"
        >
          Logout
        </button>
      </div>
    </header>
  );
}