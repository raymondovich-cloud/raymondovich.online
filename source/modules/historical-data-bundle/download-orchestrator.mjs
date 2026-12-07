/* Version: 1.0.0 */
/* Updated: 2026-12-07 */

function serializeError(error) {
  return {
    name: typeof error?.name === "string" ? error.name : "Error",
    message: String(error?.message ?? error ?? "Unknown job error").slice(0, 500)
  };
}

function snapshot(results, total, current = null) {
  const counts = { queued: 0, running: 0, succeeded: 0, failed: 0, cancelled: 0 };
  for (const result of results) counts[result.status] += 1;
  return {
    total,
    completed: counts.succeeded + counts.failed + counts.cancelled,
    ...counts,
    current_job_id: current?.job_id ?? null,
    current_status: current?.status ?? null
  };
}

/**
 * Execute an exchange-isolated plan with bounded concurrency.
 * The injected adapter owns transport, pagination, retries and normalization.
 * The orchestrator owns scheduling, cancellation, per-job outcomes and progress.
 */
export async function executeDownloadPlan(plan, {
  executeJob,
  concurrency = 3,
  signal,
  onProgress
} = {}) {
  if (!plan || typeof plan.exchange !== "string" || !plan.exchange) {
    throw new TypeError("A single-exchange download plan is required");
  }
  if (!Array.isArray(plan.jobs) || plan.jobs.length === 0
    || plan.job_count !== plan.jobs.length) {
    throw new TypeError("Plan jobs and job_count must be a non-empty consistent list");
  }
  if (typeof executeJob !== "function") throw new TypeError("executeJob callback is required");
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 16) {
    throw new RangeError("concurrency must be an integer from 1 to 16");
  }
  if (signal !== undefined && (!signal || typeof signal.aborted !== "boolean")) {
    throw new TypeError("signal must be an AbortSignal");
  }
  if (onProgress !== undefined && typeof onProgress !== "function") {
    throw new TypeError("onProgress must be a function");
  }

  const ids = new Set();
  for (const job of plan.jobs) {
    if (!job || typeof job.job_id !== "string" || !job.job_id
      || job.exchange !== plan.exchange || typeof job.required !== "boolean") {
      throw new TypeError("Every job must have a unique ID, matching exchange and required flag");
    }
    if (ids.has(job.job_id)) throw new TypeError("Duplicate job ID: " + job.job_id);
    ids.add(job.job_id);
  }

  const results = plan.jobs.map(job => ({ job, status: "queued" }));
  let cursor = 0;
  const total = plan.jobs.length;
  const notify = current => {
    if (onProgress) onProgress(snapshot(results, total, current));
  };

  function cancelQueued() {
    while (cursor < total) {
      const index = cursor++;
      results[index] = {
        job: plan.jobs[index],
        status: "cancelled",
        reason: "aborted_before_start"
      };
      notify({ job_id: plan.jobs[index].job_id, status: "cancelled" });
    }
  }

  async function worker() {
    while (cursor < total) {
      if (signal?.aborted) {
        cancelQueued();
        return;
      }
      const index = cursor++;
      const job = plan.jobs[index];
      results[index] = { job, status: "running" };
      notify({ job_id: job.job_id, status: "running" });
      try {
        const value = await executeJob(job, { signal });
        results[index] = { job, status: "succeeded", value };
      } catch (error) {
        const cancelled = signal?.aborted === true || error?.name === "AbortError";
        results[index] = {
          job,
          status: cancelled ? "cancelled" : "failed",
          ...(cancelled ? { reason: "aborted" } : { error: serializeError(error) })
        };
      }
      notify({ job_id: job.job_id, status: results[index].status });
      if (signal?.aborted) {
        cancelQueued();
        return;
      }
    }
  }

  notify();
  const workerCount = Math.min(concurrency, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const requiredJobs = results.filter(result => result.job.required);
  const optionalJobs = results.filter(result => !result.job.required);
  const requiredFailures = requiredJobs.filter(result => result.status !== "succeeded");
  const optionalFailures = optionalJobs.filter(result => result.status !== "succeeded");
  const succeeded = results.filter(result => result.status === "succeeded").length;
  const failed = results.filter(result => result.status === "failed").length;
  const cancelled = results.filter(result => result.status === "cancelled").length;
  const complete = requiredJobs.length > 0
    ? requiredFailures.length === 0
    : results.every(result => result.status === "succeeded");

  return {
    exchange: plan.exchange,
    total_jobs: total,
    succeeded_jobs: succeeded,
    failed_jobs: failed,
    cancelled_jobs: cancelled,
    complete,
    cancelled: cancelled > 0 || signal?.aborted === true,
    required_failures: requiredFailures,
    optional_failures: optionalFailures,
    jobs: results
  };
}
