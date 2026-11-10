import { describe, expect, it } from "vitest";
import { titleMentions } from "./gdelt";

describe("titleMentions", () => {
  it("matches a place as a whole word, ignoring case", () => {
    expect(titleMentions("Shane James found guilty in AUSTIN shooting trial", "Austin")).toBe(true);
  });

  it("rejects headlines that do not name the place", () => {
    expect(titleMentions("Investigators recover voice recorder from jet crash in Florida", "Austin")).toBe(false);
    expect(titleMentions("No. 4 UConn rolls past Wagner 83-41", "Austin")).toBe(false);
  });

  it("does not match inside a longer word", () => {
    expect(titleMentions("Austinites line up for tacos", "Austin")).toBe(false);
    expect(titleMentions("Port Austin hosts a fair", "Austin")).toBe(true);
  });

  it("handles multi-word places, accents and regex characters", () => {
    expect(titleMentions("San Antonio council votes on budget", "San Antonio")).toBe(true);
    expect(titleMentions("Fiesta in São Paulo", "Sao Paulo")).toBe(true);
    expect(titleMentions("Mayor of St. John's resigns", "St. John's")).toBe(true);
    expect(titleMentions("Something (odd) happens", "a+b")).toBe(false);
  });

  it("keeps everything when the term is empty", () => {
    expect(titleMentions("Anything", "")).toBe(true);
  });
});
