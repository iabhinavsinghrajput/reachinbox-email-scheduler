import { Client, estypes } from "@elastic/elasticsearch";
import { prisma } from "./prisma";

const INDEX = "emails";

export const es = new Client({
  node: process.env.ELASTIC_URL || "http://localhost:9200",
});

// Index banao (mapping ke saath). Pehle se hai to kuch nahi karta.
export async function ensureIndex() {
  const exists = await es.indices.exists({ index: INDEX });
  if (exists) return;

  await es.indices.create({
    index: INDEX,
    mappings: {
      properties: {
        userId: { type: "keyword" },
        senderEmail: { type: "keyword" },
        toEmail: { type: "text" },
        subject: { type: "text" },
        body: { type: "text" },
        status: { type: "keyword" },
        scheduledAt: { type: "date" },
        sentAt: { type: "date" },
      },
    },
  });
}

// DB se email padho aur Elasticsearch mein save/update karo.
// Elasticsearch band ho to bhi email bhejna na ruke, isliye error sirf log hota hai.
export async function indexEmail(emailId: string) {
  try {
    const e = await prisma.email.findUnique({
      where: { id: emailId },
      include: { sender: { select: { email: true } } },
    });
    if (!e) return;

    await es.index({
      index: INDEX,
      id: e.id,
      document: {
        userId: e.userId,
        senderEmail: e.sender.email,
        toEmail: e.toEmail,
        subject: e.subject,
        body: e.body,
        status: e.status,
        scheduledAt: e.scheduledAt,
        sentAt: e.sentAt,
      },
    });
  } catch (err) {
    console.error("Elasticsearch index failed:", err);
  }
}

export async function searchEmails(userId: string, q: string, status?: string) {
  const must: estypes.QueryDslQueryContainer[] = q
    ? [
        {
          multi_match: {
            query: q,
            fields: ["subject^2", "body", "toEmail"],
            fuzziness: "AUTO", // chhoti spelling galti bhi chalegi
          },
        },
      ]
    : [{ match_all: {} }];

  const filter: estypes.QueryDslQueryContainer[] = [{ term: { userId } }];
  if (status) filter.push({ term: { status } });

  const r = await es.search({
    index: INDEX,
    size: 50,
    query: { bool: { must, filter } },
  });

  return r.hits.hits.map((h) => ({
    id: h._id,
    ...(h._source as Record<string, unknown>),
  }));
}