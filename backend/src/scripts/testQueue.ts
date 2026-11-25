import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { emailQueue } from "../queue/emailQueue";

const prisma = new PrismaClient();

async function main() {
  const sender = await prisma.sender.findFirst();
  if (!sender) throw new Error("No sender found. Run npm run seed first.");

  const scheduledAt = new Date(Date.now() + 30_000); // 30 second baad

  const email = await prisma.email.create({
    data: {
      userId: sender.userId,
      senderId: sender.id,
      toEmail: "someone@example.com",
      subject: "Delayed test",
      body: "This email was scheduled 30 seconds ahead.",
      scheduledAt,
    },
  });

  const delay = Math.max(scheduledAt.getTime() - Date.now(), 0);

  await emailQueue.add(
    "send-email",
    { emailId: email.id },
    { jobId: email.id, delay }
  );

  console.log(`Queued ${email.id}, will send at ${scheduledAt.toISOString()}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await emailQueue.close();
    await prisma.$disconnect();
    process.exit(0);
  });