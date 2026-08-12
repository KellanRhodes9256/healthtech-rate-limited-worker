const API_ROOT = "https://api.infrai.cc";
type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: unknown;
  metadata?: unknown;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function post<T>(path: string, body: Record<string, unknown>, requestId: string): Promise<T> {
  const apiKey = process.env.INFRAI_API_KEY;
  if (!apiKey) throw new Error("Set INFRAI_API_KEY before making an Infrai request.");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(`${API_ROOT}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": requestId,
      },
      body: JSON.stringify(body),
    });
    const envelope = await response.json() as Envelope<T>;
    if (response.ok && envelope.ok) {
      return envelope.data as T;
    }
    if (response.status !== 429 || attempt === 4) {
      throw new Error(`Infrai request failed: ${JSON.stringify(envelope.error ?? envelope.metadata)}`);
    }
    const retryAfter = Number(response.headers.get("Retry-After"));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : 250 * 2 ** attempt;
    await delay(waitMs);
  }
  throw new Error("Request retry loop ended unexpectedly.");
}

export const infrai = {
  queue: {
    consume: (queueId: string, maxMessages: number, visibilityTimeout: number) =>
      post<Array<{ message_id: string; payload: unknown }>>(
        "/v1/queue/consume",
        { queue: queueId, max_messages: maxMessages, visibility_timeout: visibilityTimeout },
        `consume-${queueId}`,
      ),
    ack: (queueId: string, messageId: string) =>
      post<unknown>(
        "/v1/queue/ack",
        { queue: queueId, message_id: messageId, idempotency_key: `ack-${messageId}` },
        `ack-${messageId}`,
      ),
  },
};
