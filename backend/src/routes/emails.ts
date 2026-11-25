import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { emailQueue } from "../queue/emailQueue";
import { AuthedRequest } from "../middleware/auth";
import { indexEmail, searchEmails } from "../lib/elastic";

export const emailsRouter = Router();

const scheduleSchema = z.object({
  senderId: z.string().min(1),
  subject: z.string().min(1),
  body: z.string().min(1),
  recipients: z.array(z.string().email()).min(1).max(1000),
  startTime: z.string().datetime(), // ISO format, jaise 2026-11-24T18:30:00.000Z
  delayBetweenSeconds: z.number().int().min(0).default(0),
  hourlyLimit: z.number().int().min(1).optional(),
  attachments: z
    .array(
      z.object({
        name: z.string().min(1).max(255),
        type: z.string().max(100),
        data: z.string().min(1), // base64
      })
    )
    .max(5)
    .optional(),
});

// base64 string ka asli size (bytes) ~ length * 3/4
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const statusSchema = z.enum(["SCHEDULED", "PROCESSING", "SENT", "FAILED"]);

// Email schedule karo
emailsRouter.post("/schedule", async (req: AuthedRequest, res) => {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ errors: parsed.error.issues });
    return;
  }

  const { senderId, subject, body, recipients, startTime, delayBetweenSeconds, hourlyLimit, attachments } =
    parsed.data;

  const totalBytes = (attachments ?? []).reduce((sum, a) => sum + (a.data.length * 3) / 4, 0);
  if (totalBytes > MAX_ATTACHMENT_BYTES) {
    res.status(400).json({ error: "Attachments total 5MB se zyada nahi ho sakte" });
    return;
  }

  const sender = await prisma.sender.findFirst({
    where: { id: senderId, userId: req.userId! },
  });
  if (!sender) {
    res.status(404).json({ error: "Sender not found" });
    return;
  }

  // Attachments ek baar save, saare emails us group ko point karte hain
  const group =
    attachments && attachments.length > 0
      ? await prisma.attachmentGroup.create({ data: { files: attachments } })
      : null;

  const start = new Date(startTime).getTime();
  const created = [];

  for (let i = 0; i < recipients.length; i++) {
    // Har recipient ka time pichle se delayBetweenSeconds aage
    const scheduledAt = new Date(start + i * delayBetweenSeconds * 1000);

    const email = await prisma.email.create({
      data: {
        userId: req.userId!,
        senderId: sender.id,
        toEmail: recipients[i],
        subject,
        body,
        scheduledAt,
        hourlyLimit,
        attachmentGroupId: group?.id ?? null,
      },
    });

    await indexEmail(email.id);

    const delay = Math.max(scheduledAt.getTime() - Date.now(), 0);
    await emailQueue.add(
      "send-email",
      { emailId: email.id },
      { jobId: email.id, delay }
    );

    created.push({ id: email.id, toEmail: email.toEmail, scheduledAt });
  }

  res.status(201).json({ count: created.length, emails: created });
});

// Emails ki list (optional ?status=SENT wagairah)
emailsRouter.get("/", async (req: AuthedRequest, res) => {
  const status = statusSchema.safeParse(req.query.status);

  const emails = await prisma.email.findMany({
    where: { userId: req.userId!, ...(status.success ? { status: status.data } : {}) },
    orderBy: { scheduledAt: "asc" },
    include: { sender: { select: { email: true } } },
  });

  res.json(emails);
});
// Elasticsearch se search: ?q=word&status=SENT
emailsRouter.get("/search", async (req: AuthedRequest, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const status = statusSchema.safeParse(req.query.status);

  try {
    const hits = await searchEmails(req.userId!, q, status.success ? status.data : undefined);
    const ids = hits.map((h) => String(h.id));

    // Poora record MySQL se (source of truth), taaki frontend ka Email type wahi rahe
    const rows = await prisma.email.findMany({
      where: { id: { in: ids }, userId: req.userId! },
      include: { sender: { select: { email: true } } },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    res.json(ids.map((id) => byId.get(id)).filter(Boolean));
  } catch (err) {
    console.error("Search failed:", err);
    res.status(503).json({ error: "Search is unavailable right now" });
  }
});