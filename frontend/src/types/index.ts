export type EmailStatus = "SCHEDULED" | "PROCESSING" | "SENT" | "FAILED";

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  slackConnected: boolean;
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
  previewUrl: string | null;
  attachmentGroupId: string | null;
  sender: { email: string };
}

export interface Attachment {
  name: string;
  type: string;
  data: string; // base64
}

export interface ScheduleInput {
  senderId: string;
  subject: string;
  body: string;
  recipients: string[];
  startTime: string;
  delayBetweenSeconds: number;
  hourlyLimit: number;
  attachments?: Attachment[];
}