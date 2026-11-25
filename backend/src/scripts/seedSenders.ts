import "dotenv/config";
import nodemailer from "nodemailer";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const TARGET_SENDERS = 3;

async function main() {
  const user = await prisma.user.upsert({
    where: { googleId: "demo-google-id" },
    update: {},
    create: {
      googleId: "demo-google-id",
      email: "demo@example.com",
      name: "Demo User",
    },
  });

  // Jitne senders pehle se hain, unhe count karo
  let count = await prisma.sender.count({ where: { userId: user.id } });
  console.log(`Already in DB: ${count}`);

  let tries = 0;
  while (count < TARGET_SENDERS && tries < 10) {
    tries++;
    const account = await nodemailer.createTestAccount();

    const exists = await prisma.sender.findFirst({
      where: { userId: user.id, email: account.user },
    });
    if (exists) {
      console.log("Ethereal returned the same account. Run the seed again for the next sender.");
      break;
    }

    await prisma.sender.create({
      data: {
        userId: user.id,
        email: account.user,
        smtpHost: account.smtp.host,
        smtpPort: account.smtp.port,
        smtpUser: account.user,
        smtpPass: account.pass,
      },
    });

    count++;
    console.log(`Sender ${count} created: ${account.user}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());