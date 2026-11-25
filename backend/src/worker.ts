import "dotenv/config";
import { Worker, DelayedError } from "bullmq";
import nodemailer from "nodemailer";
import { PrismaClient } from "@prisma/client";
import { connection } from "./config/redis";
import { EMAIL_QUEUE } from "./queue/emailQueue";
import { ensureIndex, indexEmail } from "./lib/elastic";

const prisma = new PrismaClient();
const HOURLY_LIMIT = Number(process.env.MAX_EMAILS_PER_HOUR) || 100;
const HOUR_MS = 3_600_000;
const MAX_ATTEMPTS = 3;

function errorText(err: unknown): string {
  const e = err as { code?: string; message?: string; errors?: { code?: string }[] };
  const code = e.code || e.errors?.[0]?.code || "";
  return `${code} ${e.message || ""}`.trim() || "Unknown send error";
}

function rateKey(senderId: string, now: number) {
  return `rate:${senderId}:${Math.floor(now / HOUR_MS)}`;
}

async function notifySlack(userId: string, text: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { slackWebhookUrl: true },
  });
  if (!user?.slackWebhookUrl) {
    console.log("Slack not connected for this user, skipping notification");
    return;
  }

  try {
    const r = await fetch(user.slackWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    console.log(`Slack notification sent (status ${r.status})`);
  } catch (err) {
    console.error("Slack notify failed:", err);
  }
}

const worker = new Worker(
  EMAIL_QUEUE,
  async (job, token) => {
    const { emailId } = job.data as { emailId: string };

    const email = await prisma.email.findUnique({
      where: { id: emailId },
      include: { sender: true, attachmentGroup: true },
    });

    if (!email || email.status !== "SCHEDULED") {
      console.log(`Skipping ${emailId}: not found or not scheduled`);
      return;
    }

    // 1) Hourly limit check
    const limit = email.hourlyLimit ?? HOURLY_LIMIT;
    const now = Date.now();
    const key = rateKey(email.senderId, now);
    const count = await connection.incr(key);
    if (count === 1) await connection.expire(key, 2 * 3600);

    if (count > limit) {
      await connection.decr(key); // ye slot humne use nahi kiya
      const nextHour = (Math.floor(now / HOUR_MS) + 1) * HOUR_MS;

      // Ek sender ke liye ek ghante mein sirf ek baar Slack message
      const notified = await connection.set(
        `slack-notified:${email.senderId}:${Math.floor(now / HOUR_MS)}`,
        "1",
        "EX",
        2 * 3600,
        "NX"
      );
      if (notified === "OK") {
        await notifySlack(
          email.userId,
          `Hourly limit (${limit}/hour) reached for ${email.sender.email}. Remaining emails moved to ${new Date(nextHour).toISOString()}.`
        );
      }

      await prisma.email.update({
        where: { id: emailId },
        data: { scheduledAt: new Date(nextHour) },
      });
      await indexEmail(emailId);

      await job.moveToDelayed(nextHour, token);
      console.log(
        `Rate limit hit for ${email.sender.email}. ${emailId} moved to ${new Date(nextHour).toISOString()}`
      );
      throw new DelayedError();
    }

    // 2) Email claim karo (SCHEDULED -> PROCESSING)
    const claimed = await prisma.email.updateMany({
      where: { id: emailId, status: "SCHEDULED" },
      data: { status: "PROCESSING", attempts: { increment: 1 } },
    });

    if (claimed.count === 0) {
      await connection.decr(key);
      console.log(`Skipping ${emailId}: already picked up`);
      return;
    }

    // 3) Bhejo
    try {
      const transporter = nodemailer.createTransport({
        host: email.sender.smtpHost,
        port: email.sender.smtpPort,
        secure: false,
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        auth: { user: email.sender.smtpUser, pass: email.sender.smtpPass },
      });

      const files = (email.attachmentGroup?.files ?? []) as unknown as { name: string; type: string; data: string }[];

      const info = await transporter.sendMail({
        from: email.sender.email,
        to: email.toEmail,
        subject: email.subject,
        text: email.body,
        attachments: files.map((f) => ({
          filename: f.name,
          content: Buffer.from(f.data, "base64"),
          contentType: f.type || undefined,
        })),
      });

      // Ethereal ka preview link save karte hain, taaki dashboard se kholi ja sake
      const previewUrl = nodemailer.getTestMessageUrl(info) || null;

      await prisma.email.update({
        where: { id: emailId },
        data: { status: "SENT", sentAt: new Date(), previewUrl },
      });
      await indexEmail(emailId);

      console.log(`[${new Date().toISOString()}] Sent ${emailId} (${count}/${limit} this hour)`);
      console.log("Preview URL:", previewUrl);
    } catch (err) {
      const attemptsUsed = email.attempts + 1; // claim ne attempts 1 badhaya tha

      if (attemptsUsed < MAX_ATTEMPTS) {
        // Dobara koshish: thodi der baad
        const retryAt = Date.now() + 30_000 * attemptsUsed;
        await prisma.email.update({
          where: { id: emailId },
          data: {
            status: "SCHEDULED",
            scheduledAt: new Date(retryAt),
            error: errorText(err),
          },
        });
        await indexEmail(emailId);
        await connection.decr(key); // ye slot use nahi hua
        await job.moveToDelayed(retryAt, token);
        console.log(
          `Send failed for ${emailId}, retry ${attemptsUsed}/${MAX_ATTEMPTS} at ${new Date(retryAt).toISOString()}`
        );
        throw new DelayedError();
      }

      await prisma.email.update({
        where: { id: emailId },
        data: { status: "FAILED", error: errorText(err) },
      });
      await indexEmail(emailId);
      console.error(`Failed ${emailId} after ${attemptsUsed} attempts:`, err);
    }
  },
  {
    connection,
    concurrency: Number(process.env.WORKER_CONCURRENCY) || 5,
    limiter: { max: 1, duration: Number(process.env.MIN_DELAY_MS) || 2000 },
  }
);

ensureIndex().catch((err) => console.error("Elasticsearch setup failed:", err));
console.log(`Worker started (default limit: ${HOURLY_LIMIT} emails/hour/sender)`);