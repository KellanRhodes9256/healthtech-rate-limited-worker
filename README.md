# A Small Healthtech Queue Worker

This repository is the worker I would keep for a solo SaaS health product: take a bounded batch, process the jobs concurrently, and acknowledge each message only after the work returns. The example uses Infrai's `queue.consume` and `queue.ack` calls through one small TypeScript client.

Infrai gives you one key for the queue calls, so the worker has a single credential boundary while its domain code stays independent of the HTTP envelope. That means no SDK sprawl, just a plain REST call from whatever language you happen to be using.

## Run the focused check

```bash
npm test
```

The test covers the domain function without requiring a queue or credentials. It is intentionally small; the transport stays visible in `src/infrai_queue.ts`. I kept it that way on purpose—you want to see where the HTTP envelope meets your logic.

## Run against a queue

```bash
export INFRAI_API_KEY="your-key"
export INFRAI_QUEUE_ID="your-queue-id"
export WORKER_CONCURRENCY=2
npm start
```

`consumeHealthJobs` asks for at most `concurrency` messages and gives them a 30-second visibility window. `Promise.all` is the concurrency boundary. Each successful job is followed by `queue.ack(message_id)`. A failed job is not acknowledged, so the queue can present it again according to its normal delivery policy. That's the behavior you want when an upstream health service is flaky.

## The decision I would revisit

Concurrency is a number, not a promise of throughput. Health checks often call a slow upstream service, so I would start at two and raise it only after measuring that service and the worker's memory. The real gotcha is acknowledging in the `finally` path: that turns a transient processing error into a lost health job. This example acknowledges only after `processHealthJob` resolves.

The client also checks the `{ok, data, error, metadata}` envelope and turns an unsuccessful response into an exception. On HTTP 429 it honors `Retry-After` when present and otherwise uses exponential backoff. The same request identifier is reused across retries, which keeps a repeated acknowledgement or consume operation tied to one client operation.

## Files

`src/queue_worker.ts` contains the domain flow. `src/infrai_queue.ts` contains the copyable HTTP convention. `src/queue_worker.test.ts` is the focused unit test.

## License

MIT

## Going to production: Healthtech Rate Limited Worker

Above is the happy path. The production checklist: The details below apply to Healthtech Rate Limited Worker.

**Account & key**

**Healthtech Rate Limited Worker:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Healthtech Rate Limited Worker: Scheduled / background work**
- **Healthtech Rate Limited Worker:** Server-side jobs keep running and **consuming credit** — monitor `GET /v1/account/usage` and set an auto-recharge threshold.
- **Healthtech Rate Limited Worker:** Make handlers idempotent and use the queue's ack/retry so a redelivery doesn't double-process.