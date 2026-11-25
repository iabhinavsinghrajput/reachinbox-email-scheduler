import "dotenv/config";
import { prisma } from "../lib/prisma";
import { ensureIndex, indexEmail } from "../lib/elastic";

async function main() {
  await ensureIndex();
  const emails = await prisma.email.findMany({ select: { id: true } });
  for (const e of emails) {
    await indexEmail(e.id);
  }
  console.log(`Indexed ${emails.length} emails`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });