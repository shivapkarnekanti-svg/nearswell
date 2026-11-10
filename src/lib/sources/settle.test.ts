import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { settleJobs } from "./settle";

const item = (title: string): Item => ({ title, url: `https://example.com/${title}`, source: "s", kind: "news", scope: "local", weight: 1 });
const after = <T>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const failAfter = (ms: number) => new Promise<Item[]>((_, rej) => setTimeout(() => rej(new Error("boom")), ms));

describe("settleJobs", () => {
  it("collects used and failed sources", async () => {
    const r = await settleJobs([
      { name: "a", run: Promise.resolve([item("A")]) },
      { name: "empty", run: Promise.resolve([]) },
      { name: "bad", run: failAfter(1) },
    ]);
    expect(r.items.map((i) => i.title)).toEqual(["A"]);
    expect(r.used).toEqual(["a"]);
    expect(r.failed).toEqual(["bad"]);
  });

  it("gives a slow source only the grace window after the fast ones finish", async () => {
    const started = Date.now();
    const r = await settleJobs(
      [
        { name: "fast", run: after(10, [item("F")]) },
        { name: "slow", slow: true, run: after(2_000, [item("S")]) },
      ],
      { graceMs: 50 },
    );
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(r.used).toEqual(["fast"]);
    expect(r.failed).toEqual(["slow"]);
  });

  it("keeps a slow source that finishes inside the window", async () => {
    const r = await settleJobs(
      [
        { name: "fast", run: after(10, [item("F")]) },
        { name: "slow", slow: true, run: after(60, [item("S")]) },
      ],
      { graceMs: 500 },
    );
    expect(r.used.sort()).toEqual(["fast", "slow"]);
    expect(r.failed).toEqual([]);
  });

  it("a slow job that rejects later does not cause an unhandled rejection", async () => {
    const slow = failAfter(80);
    const r = await settleJobs([{ name: "slow", slow: true, run: slow }], { graceMs: 10 });
    expect(r.failed).toEqual(["slow"]);
    await after(120, null);
  });

  it("applies the hard timeout to fast jobs", async () => {
    const r = await settleJobs([{ name: "hang", run: after(2_000, [item("X")]) }], { hardMs: 30 });
    expect(r.failed).toEqual(["hang"]);
  });
});
