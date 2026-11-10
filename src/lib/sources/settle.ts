import type { Item } from "../types";

export interface GatherResult {
  items: Item[];
  used: string[];
  failed: string[];
}

export interface Job {
  name: string;
  run: Promise<Item[]>;
  /** A slow, optional source (GDELT is throttled to one call per 5 s). It gets only a short grace window after the fast sources finish. */
  slow?: boolean;
}

export interface SettleOptions {
  /** Longest any job may run. */
  hardMs?: number;
  /** How long slow jobs may keep running after every fast job has settled. */
  graceMs?: number;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}

/**
 * Wait for all jobs, but never let a slow source hold the page up: once the fast sources are in,
 * slow ones get `graceMs` more. A slow job that misses the window counts as failed for this
 * response, yet its own cache still fills when it finishes, so the next request has it.
 */
export async function settleJobs(jobs: Job[], { hardMs = 25_000, graceMs = 4_000 }: SettleOptions = {}): Promise<GatherResult> {
  const fastDone = Promise.allSettled(jobs.filter((j) => !j.slow).map((j) => withTimeout(j.run, hardMs)));
  const graceOver = fastDone.then(() => new Promise<void>((resolve) => setTimeout(resolve, graceMs)));
  const lateRun = (run: Promise<Item[]>) => Promise.race([run, graceOver.then((): Item[] => { throw new Error("slow source missed the grace window"); })]);

  const settled = await Promise.allSettled(jobs.map((j) => withTimeout(j.slow ? lateRun(j.run) : j.run, hardMs)));
  const items: Item[] = [];
  const used = new Set<string>();
  const failed = new Set<string>();
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") {
      if (r.value.length) used.add(jobs[i].name);
      items.push(...r.value);
    } else {
      failed.add(jobs[i].name);
    }
  });
  return { items, used: [...used], failed: [...failed] };
}
