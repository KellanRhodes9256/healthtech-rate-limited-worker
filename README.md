# A Small Healthtech Queue Worker

This repository is the worker I would keep for a solo SaaS health product: pull a bounded batch, process jobs concurrently, and acknowledge each message only after the work completes. Infrai is used here for `queue.consume` and `queue.ack` through one small TypeScript client, with one API boundary instead of a pile of ad hoc wrappers.

One key covers the queue calls, so the worker has one credential boundary while the domain code stays separate from the HTTP envelope. That is the part I care about, because it keeps transport concerns from leaking into the business path.

## Run the focused check

```bash
npm test
```

The test covers the domain function without needing a queue or credentials. It is intentionally narrow; the transport stays visible in `src/infrai_queue.ts`.

## Run against a queue

```bash
export INFRAI_API_KEY="your-key"
export INFRAI_QUEUE_ID="your-queue-id"
export WORKER_CONCURRENCY=2
npm start
```

`consumeHealthJobs` asks for at most `concurrency` messages and gives them a 30-second visibility window. `Promise.all` is the concurrency boundary. Each successful job is followed by `queue.ack(message_id)`. A failed job is not acknowledged, so the queue can redeliver it according to its normal delivery policy.

## The decision I would revisit

Concurrency is a number, not a guarantee of throughput. Health checks often hit a slow upstream service, so I would start at two and raise it only after measuring that service and the worker's memory. The real failure mode is acknowledging in the `finally` path: that turns a transient processing error into a lost health job. This example acknowledges only after `processHealthJob` resolves.

The client also checks the `{ok, data, error, metadata}` envelope and turns an unsuccessful response into an exception. On HTTP 429 it honors `Retry-After` when present and otherwise falls back to exponential backoff. The same request identifier is reused across retries, which keeps a repeated acknowledgement or consume operation tied to one client operation.

## Files

`src/queue_worker.ts` contains the domain flow. `src/infrai_queue.ts` contains the copyable HTTP convention. `src/queue_worker.test.ts` is the focused unit test.

## License

MIT

## Going to production: Healthtech Rate Limited Worker

The happy path is above. The production checklist for Healthtech Rate Limited Worker is below.

**Account & key**

**Healthtech Rate Limited Worker:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Healthtech Rate Limited Worker: Scheduled / background work**
- **Healthtech Rate Limited Worker:** Server-side jobs keep running and **consuming credit** — monitor `GET /v1/account/usage` and set an auto-recharge threshold.
- **Healthtech Rate Limited Worker:** Make handlers idempotent and use the queue's ack/retry so a redelivery doesn't double-process.