import "dotenv/config";
import express from "express";
import cors from "cors";
import { emailsRouter } from "./routes/emails";
import { sendersRouter } from "./routes/senders";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { emailQueue } from "./queue/emailQueue";
import cookieParser from "cookie-parser";
import { authRouter } from "./routes/auth";
import { requireAuth } from "./middleware/auth";
import { slackRouter } from "./routes/slack";
import { ensureIndex } from "./lib/elastic";

const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173", credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" })); // attachments base64 mein aati hain

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/emails", requireAuth, emailsRouter);
app.use("/api/senders", requireAuth, sendersRouter);
app.use("/api/slack", slackRouter);

const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath("/admin/queues");
createBullBoard({ queues: [new BullMQAdapter(emailQueue)], serverAdapter });
app.use("/admin/queues", requireAuth, serverAdapter.getRouter());

const PORT = Number(process.env.PORT) || 4000;

ensureIndex().catch((err) => console.error("Elasticsearch setup failed:", err));
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});