/** Agreement statistics between AI scores and human scores (both on a 0-100 scale). Pure functions. */
export interface AgreementStats {
  n: number;
  mae: number;
  bias: number; // mean(AI - human); positive = AI is more lenient
  pearson: number | null;
  spearman: number | null;
  withinTolerancePct: number; // share of samples with |AI - human| <= tolerance
  tolerance: number;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function pearson(x: number[], y: number[]): number | null {
  if (x.length !== y.length || x.length < 2) return null;
  const mx = mean(x), my = mean(y);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < x.length; i++) {
    num += (x[i] - mx) * (y[i] - my);
    dx += (x[i] - mx) ** 2;
    dy += (y[i] - my) ** 2;
  }
  return dx === 0 || dy === 0 ? null : num / Math.sqrt(dx * dy);
}

/** Average ranks (ties share the mean rank). */
export function ranks(xs: number[]): number[] {
  const order = xs.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(xs.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1].v === order[i].v) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[order[k].i] = r;
    i = j + 1;
  }
  return out;
}

export const spearman = (x: number[], y: number[]) => pearson(ranks(x), ranks(y));

export function agreementStats(ai: number[], human: number[], tolerance = 10): AgreementStats {
  if (ai.length !== human.length || ai.length === 0) throw new Error("Need two non-empty arrays of equal length");
  const diffs = ai.map((a, i) => a - human[i]);
  const r = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000);
  return {
    n: ai.length,
    mae: Math.round(mean(diffs.map(Math.abs)) * 10) / 10,
    bias: Math.round(mean(diffs) * 10) / 10,
    pearson: r(pearson(ai, human)),
    spearman: r(spearman(ai, human)),
    withinTolerancePct: Math.round((diffs.filter((d) => Math.abs(d) <= tolerance).length / diffs.length) * 1000) / 10,
    tolerance,
  };
}
