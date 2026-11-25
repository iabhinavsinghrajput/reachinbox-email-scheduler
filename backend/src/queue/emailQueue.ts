import { Queue } from "bullmq";
import { connection } from "../config/redis";

export const EMAIL_QUEUE = "email-queue";

export const emailQueue = new Queue(EMAIL_QUEUE, { connection });