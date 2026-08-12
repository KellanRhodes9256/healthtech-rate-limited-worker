import { infrai } from "./infrai_queue.ts";

type HealthJob = {
  patient_id: string;
  check: string;
};

export async function processHealthJob(payload: unknown): Promise<string> {
  const job = payload as HealthJob;
  if (!job || typeof job.patient_id !== "string" || typeof job.check !== "string") {
    throw new Error("A health job needs patient_id and check.");
  }
  return `processed ${job.check} for ${job.patient_id}`;
}

export async function consumeHealthJobs(queueId: string, concurrency = 2): Promise<string[]> {
  const response = await infrai.queue.consume(queueId, concurrency, 30);
  const messages = response ?? [];
  const results = await Promise.all(messages.map(async (message) => {
    const result = await processHealthJob(message.payload);
    await infrai.queue.ack(queueId, message.message_id);
    return result;
  }));
  return results;
}

if (import.meta.main) {
  const queueId = process.env.INFRAI_QUEUE_ID;
  if (!queueId) throw new Error("Set INFRAI_QUEUE_ID before starting the worker.");
  const results = await consumeHealthJobs(queueId, Number(process.env.WORKER_CONCURRENCY ?? 2));
  for (const result of results) console.log(result);
}
