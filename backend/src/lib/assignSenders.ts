import { prisma } from "./prisma";

// Naye user ke paas sender na ho to demo user ke Ethereal senders ki copy de do
export async function ensureSenders(userId: string) {
  const count = await prisma.sender.count({ where: { userId } });
  if (count > 0) return;

  const demo = await prisma.user.findUnique({
    where: { googleId: "demo-google-id" },
  });
  if (!demo) return;

  const pool = await prisma.sender.findMany({ where: { userId: demo.id } });
  if (pool.length === 0) return;

  await prisma.sender.createMany({
    data: pool.map((s) => ({
      userId,
      email: s.email,
      smtpHost: s.smtpHost,
      smtpPort: s.smtpPort,
      smtpUser: s.smtpUser,
      smtpPass: s.smtpPass,
    })),
  });
}