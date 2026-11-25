import { API_URL } from "../api/client";
import { GoogleIcon } from "../components/Icons";

export default function Login() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white p-4">
      <div className="w-full max-w-sm rounded-xl border border-gray-200 p-8">
        <h1 className="mb-5 text-center text-2xl font-bold">Login</h1>

        <a
          href={`${API_URL}/api/auth/google`}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-soft py-2.5 text-xs font-medium hover:bg-green-100"
        >
          <GoogleIcon /> Login with Google
        </a>

        <div className="my-4 flex items-center gap-3 text-[10px] text-gray-400">
          <span className="h-px flex-1 bg-gray-100" />
          or sign up through email
          <span className="h-px flex-1 bg-gray-100" />
        </div>

        {/* Email/password abhi supported nahi: sirf Google login chalta hai */}
        <div className="space-y-3" title="Only Google login is supported">
          <input
            disabled
            placeholder="Email ID"
            className="w-full cursor-not-allowed rounded-lg bg-surface px-3 py-2.5 text-xs placeholder:text-gray-500"
          />
          <input
            disabled
            type="password"
            placeholder="Password"
            className="w-full cursor-not-allowed rounded-lg bg-surface px-3 py-2.5 text-xs placeholder:text-gray-500"
          />
          <button
            disabled
            className="mt-2 w-full cursor-not-allowed rounded-lg bg-brand-dark py-2.5 text-xs font-medium text-white opacity-90"
          >
            Login
          </button>
        </div>
        <p className="mt-3 text-center text-[10px] text-gray-400"></p>
      </div>
    </div>
  );
}
