import { Router } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";

export const slackRouter = Router();

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";

// Step A: logged-in user ko Slack ke allow page par bhejo
slackRouter.get("/connect", requireAuth, (req: AuthedRequest, res) => {
  // state = 10 minute ka signed token, jisme logged-in user ka id hai
  const state = jwt.sign({ userId: req.userId, purpose: "slack" }, JWT_SECRET, {
    expiresIn: "10m",
  });

  const params = new URLSearchParams({
    client_id: process.env.SLACK_CLIENT_ID || "",
    scope: "incoming-webhook",
    redirect_uri: process.env.SLACK_REDIRECT_URI || "",
    state,
  });
  res.redirect(`https://slack.com/oauth/v2/authorize?${params.toString()}`);
});

// Step B: Slack wapas yahan bhejta hai, code aur state ke saath
slackRouter.get("/callback", async (req, res) => {
  const code = req.query.code;
  const state = req.query.state;
  if (typeof code !== "string" || typeof state !== "string" || !state) {
    res.status(400).send("Missing code or state from Slack");
    return;
  }

  // State verify karo: signature sahi ho, expire na hua ho
  let userId: string;
  try {
    const payload = jwt.verify(state, JWT_SECRET) as { userId: string; purpose: string };
    if (payload.purpose !== "slack") throw new Error("wrong purpose");
    userId = payload.userId;
  } catch {
    res.status(400).send("Invalid or expired request. Please click Connect Slack again.");
    return;
  }

  try {
    const body = new URLSearchParams({
      client_id: process.env.SLACK_CLIENT_ID || "",
      client_secret: process.env.SLACK_CLIENT_SECRET || "",
      code,
      redirect_uri: process.env.SLACK_REDIRECT_URI || "",
    });

    const r = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const data = (await r.json()) as {
      ok: boolean;
      error?: string;
      incoming_webhook?: { url: string };
    };

    if (!data.ok || !data.incoming_webhook) {
      res.status(400).send(`Slack error: ${data.error ?? "no webhook returned"}`);
      return;
    }

    const updated = await prisma.user.updateMany({
      where: { id: userId },
      data: { slackWebhookUrl: data.incoming_webhook.url },
    });

    if (updated.count === 0) {
      res.status(400).send("User not found");
      return;
    }

    res.redirect(`${FRONTEND_URL}/dashboard?slack=connected`);
  } catch (err) {
    console.error("Slack connect failed:", err);
    res.status(500).send("Slack connection failed. Please try again.");
  }
});