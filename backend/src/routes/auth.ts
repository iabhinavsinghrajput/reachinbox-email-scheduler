import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { ensureSenders } from "../lib/assignSenders";

export const authRouter = Router();

const client = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";

// 1) Google ke login page pe bhejo
authRouter.get("/google", (_req, res) => {
  const url = client.generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
  });
  res.redirect(url);
});

// 2) Google wapas yahan bhejta hai
authRouter.get("/google/callback", async (req, res) => {
  try {
    const code = req.query.code as string;
    const { tokens } = await client.getToken(code);
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token!,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const p = ticket.getPayload()!;

    const user = await prisma.user.upsert({
      where: { googleId: p.sub },
      update: { name: p.name || "", avatar: p.picture, email: p.email! },
      create: {
        googleId: p.sub,
        email: p.email!,
        name: p.name || "",
        avatar: p.picture,
      },
    });
        await ensureSenders(user.id);

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: "7d" });
    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 3600 * 1000,
    });
    res.redirect(`${FRONTEND_URL}/dashboard`);
  } catch (err) {
    console.error("Google login failed:", err);
    res.redirect(`${FRONTEND_URL}/?error=login_failed`);
  }
});

// 3) Logout
authRouter.post("/logout", (_req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, name: true, email: true, avatar: true },
  });
  res.json(user);
});