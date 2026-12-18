import { describe, expect, test } from "bun:test";
import { agreementStats, pearson, ranks, spearman } from "../src/services/agreement.ts";

describe("agreement statistics", () => {
  test("perfect agreement", () => {
    const s = agreementStats([10, 50, 90], [10, 50, 90]);
    expect(s.mae).toBe(0);
    expect(s.bias).toBe(0);
    expect(s.pearson).toBe(1);
    expect(s.withinTolerancePct).toBe(100);
  });
  test("known values: MAE, bias and tolerance share", () => {
    const s = agreementStats([60, 70, 90, 30], [50, 70, 60, 40], 10);
    expect(s.mae).toBe(12.5); // (10+0+30+10)/4
    expect(s.bias).toBe(7.5); // (10+0+30-10)/4
    expect(s.withinTolerancePct).toBe(75); // diffs 10,0,30,10 -> three within 10
  });
  test("pearson on a perfectly linear relation and a constant series", () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBe(1);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
  });
  test("ranks average ties and spearman is rank-based", () => {
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
    expect(spearman([1, 2, 3, 4], [1, 8, 27, 64])).toBe(1); // monotonic but non-linear
  });
  test("rejects mismatched input", () => {
    expect(() => agreementStats([1], [1, 2])).toThrow();
  });
});
