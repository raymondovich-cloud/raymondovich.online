import test from "node:test";
import assert from "node:assert/strict";
import { executeDownloadPlan } from "./download-orchestrator.mjs";
import { buildDownloadPlan } from "./download-planner.mjs";

function plan(jobs) {
  return { exchange: "BYBIT", job_count: jobs.length, jobs: jobs.map((job, index) => ({
    job_id: job.job_id ?? "BYBIT/BTCUSDT/LAST_PRICE/" + index,
    exchange: "BYBIT",
    required: job.required ?? true,
    ...job
  })) };
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test("orchestrator enforces concurrency bound and preserves input result order", async () => {
  const input = plan(Array.from({ length: 6 }, (_, index) => ({ job_id: "job-" + index })));
  let active = 0;
  let maxActive = 0;
  const result = await executeDownloadPlan(input, {
    concurrency: 2,
    executeJob: async job => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await delay(job.job_id === "job-0" ? 20 : 5);
      active -= 1;
      return job.job_id + "-result";
    }
  });
  assert.equal(maxActive, 2);
  assert.equal(result.complete, true);
  assert.deepEqual(result.jobs.map(item => item.job.job_id), input.jobs.map(job => job.job_id));
  assert.deepEqual(result.jobs.map(item => item.value), input.jobs.map(job => job.job_id + "-result"));
  assert.equal(result.succeeded_jobs, 6);
});

test("required failures block completion while optional failures remain separately reported", async () => {
  const input = plan([
    { job_id: "required", required: true },
    { job_id: "optional", required: false },
    { job_id: "required-ok", required: true }
  ]);
  const result = await executeDownloadPlan(input, {
    concurrency: 2,
    executeJob: async job => {
      if (job.job_id !== "required-ok") throw new Error("fixture failure " + job.job_id);
      return "ok";
    }
  });
  assert.equal(result.complete, false);
  assert.equal(result.failed_jobs, 2);
  assert.equal(result.required_failures.length, 1);
  assert.equal(result.optional_failures.length, 1);
  assert.equal(result.required_failures[0].job.job_id, "required");
  assert.equal(result.optional_failures[0].job.job_id, "optional");
});

test("optional failure does not block a fully successful required set", async () => {
  const input = plan([
    { job_id: "required", required: true },
    { job_id: "optional", required: false }
  ]);
  const result = await executeDownloadPlan(input, {
    executeJob: async job => {
      if (job.job_id === "optional") throw new Error("optional source unavailable");
      return "ok";
    }
  });
  assert.equal(result.complete, true);
  assert.equal(result.required_failures.length, 0);
  assert.equal(result.optional_failures.length, 1);
});

test("pre-aborted signal starts no jobs and marks every task cancelled", async () => {
  const controller = new AbortController();
  controller.abort();
  let called = 0;
  const result = await executeDownloadPlan(plan([{ job_id: "a" }, { job_id: "b" }]), {
    signal: controller.signal,
    executeJob: async () => { called += 1; }
  });
  assert.equal(called, 0);
  assert.equal(result.cancelled, true);
  assert.equal(result.cancelled_jobs, 2);
  assert.equal(result.complete, false);
});

test("abort during execution cancels active and queued tasks without launching more jobs", async () => {
  const controller = new AbortController();
  const input = plan([{ job_id: "active" }, { job_id: "queued-1" }, { job_id: "queued-2" }]);
  const running = executeDownloadPlan(input, {
    concurrency: 1,
    signal: controller.signal,
    executeJob: async (_job, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    })
  });
  await delay(5);
  controller.abort();
  const result = await running;
  assert.equal(result.cancelled, true);
  assert.equal(result.cancelled_jobs, 3);
  assert.deepEqual(result.jobs.map(item => item.status), ["cancelled", "cancelled", "cancelled"]);
});

test("progress snapshots report monotonic completion counts", async () => {
  const progress = [];
  await executeDownloadPlan(plan([{ job_id: "a" }, { job_id: "b" }]), {
    concurrency: 1,
    executeJob: async job => job.job_id,
    onProgress: state => progress.push(state)
  });
  const completed = progress.map(state => state.completed);
  assert.ok(completed.every((value, index) => index === 0 || value >= completed[index - 1]));
  assert.equal(progress.at(-1).completed, 2);
  assert.equal(progress.at(-1).succeeded, 2);
});

test("orchestrator rejects mixed exchange plans, duplicate IDs and invalid concurrency", async () => {
  await assert.rejects(() => executeDownloadPlan(plan([
    { job_id: "same" }, { job_id: "same" }
  ]), { executeJob: async () => null }), /Duplicate job ID/);
  const mixed = plan([{ job_id: "mixed", exchange: "BINANCE" }]);
  await assert.rejects(() => executeDownloadPlan(mixed, { executeJob: async () => null }), /matching exchange/);
  await assert.rejects(() => executeDownloadPlan(plan([{ job_id: "a" }]), {
    concurrency: 0, executeJob: async () => null
  }), /concurrency/);
});


test("default orchestrator concurrency is one active job", async () => {
  const input = plan(Array.from({ length: 4 }, (_, index) => ({ job_id: "default-" + index })));
  let active = 0;
  let maxActive = 0;
  const result = await executeDownloadPlan(input, {
    executeJob: async job => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await delay(5);
      active -= 1;
      return job.job_id;
    }
  });
  assert.equal(result.complete, true);
  assert.equal(maxActive, 1);
});


test("planner output satisfies orchestrator job contract with required and optional families", async () => {
  const startMs = Date.UTC(2025, 0, 1);
  const endMs = startMs + 86400000;
  const planned = buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE", "MARK_PRICE", "FUNDING_RATE"],
    intervalsByDataType: { LAST_PRICE: ["15m"], MARK_PRICE: ["15m"] },
    startMs,
    endMs,
    asOfMs: Date.UTC(2026, 0, 1)
  });
  const result = await executeDownloadPlan(planned, {
    executeJob: async job => ({ job_id: job.job_id })
  });
  assert.equal(result.complete, true);
  assert.equal(result.total_jobs, 3);
  assert.equal(result.required_failures.length, 0);
  assert.equal(result.optional_failures.length, 0);
});
