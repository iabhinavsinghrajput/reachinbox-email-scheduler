const BASE = "http://localhost:4000";

async function main() {
  const sendersRes = await fetch(`${BASE}/api/senders`);
  const senders = (await sendersRes.json()) as { id: string; email: string }[];

  const res = await fetch(`${BASE}/api/emails/schedule`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      senderId: senders[0].id,
      subject: "API test",
      body: "Scheduled through the API",
      recipients: ["r1@example.com", "r2@example.com", "r3@example.com"],
      startTime: new Date(Date.now() + 5_000).toISOString(),
      delayBetweenSeconds: 0,
    }),
  });

  console.log(res.status, JSON.stringify(await res.json(), null, 2));
}

main();