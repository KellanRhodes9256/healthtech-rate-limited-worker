import { test } from "node:test";
import assert from "node:assert/strict";
import { processHealthJob } from "./queue_worker.ts";

test("processes one healthtech job without touching queue transport", async () => {
  assert.equal(
    await processHealthJob({ patient_id: "p-17", check: "blood-pressure" }),
    "processed blood-pressure for p-17",
  );
});
