export type EmailStatus = "SCHEDULED" | "PROCESSING" | "SENT" | "FAILED";

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
}

export interface Sender {
  id: string;
  email: string;
}

export interface Email {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  scheduledAt: string;
  sentAt: string | null;
  status: EmailStatus;
  error: string | null;
  attempts: number;
  sender: { email: string };
}

export interface ScheduleInput {
  senderId: string;
  subject: string;
  body: string;
  recipients: string[];
  startTime: string;
  delayBetweenSeconds: number;
  hourlyLimit: number;
}