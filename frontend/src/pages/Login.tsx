import { API_URL } from "../api/client";

export default function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-10 rounded-xl shadow-md w-full max-w-sm text-center">
        <h1 className="text-2xl font-bold mb-2">ReachInbox Scheduler</h1>
        <p className="text-gray-500 mb-8">Sign in to schedule your emails</p>
        <a
          href={`${API_URL}/api/auth/google`}
          className="inline-block w-full py-3 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700"
        >
          Sign in with Google
        </a>
      </div>
    </div>
  );
}