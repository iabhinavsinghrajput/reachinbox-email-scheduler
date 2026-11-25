import "dotenv/config";
import nodemailer from "nodemailer";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Database se pehla sender uthao
  const sender = await prisma.sender.findFirst();
  if (!sender) {
    throw new Error("No sender found. Run npm run seed first.");
  }

  // SMTP connection banao
  const transporter = nodemailer.createTransport({
    host: sender.smtpHost,
    port: sender.smtpPort,
    secure: false,
    auth: {
      user: sender.smtpUser,
      pass: sender.smtpPass,
    },
  });

  // Email bhejo
  const info = await transporter.sendMail({
    from: sender.email,
    to: "someone@example.com",
    subject: "Test from my scheduler",
    text: "Hello! This is my first test email.",
  });

  console.log("Message sent:", info.messageId);
  console.log("Preview URL:", nodemailer.getTestMessageUrl(info));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());