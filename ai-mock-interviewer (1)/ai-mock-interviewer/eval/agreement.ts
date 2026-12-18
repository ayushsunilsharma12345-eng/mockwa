/**
 * Measures how closely the AI scorer agrees with HUMAN grades.
 *
 *   1. Copy eval/human_graded.template.json to eval/human_graded.json
 *   2. Add at least 30 real candidate answers, each with a humanScore (0-100) assigned by you (ideally two
 *      graders, averaged) WITHOUT looking at the AI's score first. Remove the _example entry.
 *   3. bun run eval          (uses the LLM configured in .env; refuses the mock model)
 *
 * Output: eval/results.json - the numbers for the resume's "agreement with human-graded scores" bullet.
 */
import { readFile, writeFile } from "node:fs/promises";
import { getLLM } from "../apps/api/src/llm/index.ts";
import { agreementStats } from "../apps/api/src/services/agreement.ts";
import { scoreAnswer } from "../apps/api/src/services/evaluator.ts";
import { mapLimit } from "../apps/api/src/services/question-parse.ts";

interface Sample {
  _example?: boolean;
  id: string;
  question: string;
  keyPoints: string[];
  answer: string;
  humanScore: number;
}

const allowMock = process.argv.includes("--allow-mock");
const tolerance = Number(process.env.EVAL_TOLERANCE ?? 10);
const llm = getLLM();
if (llm.isMock && !allowMock) {
  console.error("Refusing to evaluate with LLM_PROVIDER=mock: its scores are keyword overlap, not AI quality. Configure a real model (or pass --allow-mock for a pipeline smoke test).");
  process.exit(1);
}

const file = process.argv.find((a) => a.endsWith(".json")) ?? "eval/human_graded.json";
const samples = (JSON.parse(await readFile(file, "utf8")) as Sample[]).filter((s) => !s._example);
if (samples.length === 0) {
  console.error(`No samples in ${file}. See the instructions at the top of eval/agreement.ts.`);
  process.exit(1);
}
const bad = samples.find((s) => !(s.humanScore >= 0 && s.humanScore <= 100) || !s.answer || s.keyPoints?.length < 3);
if (bad) {
  console.error(`Invalid sample "${bad.id}": needs humanScore 0-100, an answer and at least 3 keyPoints.`);
  process.exit(1);
}

const scored = await mapLimit(samples, 3, async (s) => ({ id: s.id, human: s.humanScore, ai: (await scoreAnswer(llm, s)).overall }));
const stats = agreementStats(scored.map((s) => s.ai), scored.map((s) => s.human), tolerance);

const result = { ...stats, model: llm.model, provider: llm.name, mock: llm.isMock, generatedAt: new Date().toISOString(), samples: scored };
await writeFile("eval/results.json", JSON.stringify(result, null, 2));

console.log(`\nSamples: ${stats.n}   model: ${llm.model}${llm.isMock ? "  (MOCK - not a quality measurement)" : ""}`);
console.log(`Within ±${tolerance} points of the human grade: ${stats.withinTolerancePct}%`);
console.log(`MAE ${stats.mae}   bias ${stats.bias} (+ = AI more lenient)   Pearson r ${stats.pearson}   Spearman ρ ${stats.spearman}`);
if (stats.n < 30) console.warn(`\n⚠ Only ${stats.n} samples: too few to quote. Aim for 30 or more.`);
