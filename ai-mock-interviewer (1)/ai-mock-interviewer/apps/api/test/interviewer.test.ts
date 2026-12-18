import { describe, expect, test } from "bun:test";
import { fromReference, mapLimit, parseGenerated, pickTopics, shuffle } from "../src/services/question-parse.ts";

const good = { question: "How would you design an idempotent payment API?", keyPoints: ["a", "b", "c", "d"], difficulty: "HARD", topic: "payments" };

describe("parseGenerated", () => {
  test("accepts a valid model reply and normalises difficulty", () => {
    const q = parseGenerated(good, "fallback", ["id1"]);
    expect(q?.difficulty).toBe("hard");
    expect(q?.topic).toBe("payments");
    expect(q?.sourceQuestionIds).toEqual(["id1"]);
  });
  test("rejects replies that are unusable", () => {
    expect(parseGenerated(null, "t", [])).toBeNull();
    expect(parseGenerated({ ...good, question: "short" }, "t", [])).toBeNull();
    expect(parseGenerated({ ...good, keyPoints: ["only", "two"] }, "t", [])).toBeNull();
    expect(parseGenerated({ ...good, keyPoints: "not an array" }, "t", [])).toBeNull();
  });
  test("caps key points at six and falls back to the requested topic", () => {
    const q = parseGenerated({ ...good, topic: "", keyPoints: ["1", "2", "3", "4", "5", "6", "7", "8"] }, "caching", []);
    expect(q?.keyPoints).toHaveLength(6);
    expect(q?.topic).toBe("caching");
  });
  test("fromReference keeps the reference verbatim", () => {
    const q = fromReference({ id: "x", slug: "s", prompt: "Explain X in depth.", topic: "t", difficulty: "easy", keyPoints: ["a", "b", "c"], similarity: 0.9 }, ["x"]);
    expect(q.text).toBe("Explain X in depth.");
  });
});

describe("topic selection and concurrency helpers", () => {
  test("pickTopics cycles when more questions than topics are requested", () => {
    const t = pickTopics(["a", "b"], undefined, 5);
    expect(t).toHaveLength(5);
    expect(new Set(t).size).toBe(2);
  });
  test("pickTopics honours requested topics and falls back when none match", () => {
    expect(pickTopics(["a", "b", "c"], ["b"], 3)).toEqual(["b", "b", "b"]);
    expect(pickTopics(["a", "b"], ["zzz"], 2)).toHaveLength(2);
    expect(pickTopics([], undefined, 3)).toEqual([]);
  });
  test("shuffle keeps all elements", () => {
    expect([...shuffle([1, 2, 3, 4, 5])].sort()).toEqual([1, 2, 3, 4, 5]);
  });
  test("mapLimit preserves order and respects the concurrency cap", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12]);
    expect(peak).toBeLessThanOrEqual(2);
  });
});
