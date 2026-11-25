import type { Email, EmailStatus, ScheduleInput, Sender, User } from "../types";

export const API_URL = "http://localhost:4000";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  me: () => request<User>("/api/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  senders: () => request<Sender[]>("/api/senders"),
  emails: (status?: EmailStatus) =>
    request<Email[]>(`/api/emails${status ? `?status=${status}` : ""}`),
  search: (q: string) =>
    request<Email[]>(`/api/emails/search?q=${encodeURIComponent(q)}`),
  schedule: (input: ScheduleInput) =>
    request<{ count: number }>("/api/emails/schedule", {
      method: "POST",
      body: JSON.stringify(input),
    }),
};