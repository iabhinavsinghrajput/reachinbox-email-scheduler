import { Router } from "express";
import { prisma } from "../lib/prisma";
import { AuthedRequest } from "../middleware/auth";

export const sendersRouter = Router();

sendersRouter.get("/", async (req: AuthedRequest, res) => {
  const senders = await prisma.sender.findMany({
    where: { userId: req.userId },
    select: { id: true, email: true },
  });
  res.json(senders);
});