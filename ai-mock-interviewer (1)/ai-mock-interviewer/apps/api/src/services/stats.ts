import { sql } from "drizzle-orm";
import { db } from "../db/client.ts";

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/**
 * Platform statistics for the resume metrics. "real" excludes load-test accounts (bench+...@example.com) and
 * answers produced by the mock LLM, so benchmark traffic never inflates usage or quality numbers.
 */
export async function adminStats() {
  const rows = (await db.execute(sql`
    select
      (select count(*) from users)::int                                            as users_total,
      (select count(*) from questions)::int                                        as questions_in_bank,
      (select count(*) from interviews where status = 'completed')::int            as interviews_completed_all,
      (select count(distinct i.user_id) from interviews i join users u on u.id = i.user_id
         where i.status = 'completed' and u.email not like 'bench+%@example.com')::int as real_users_with_completed,
      (select count(*) from interviews i join users u on u.id = i.user_id
         where i.status = 'completed' and u.email not like 'bench+%@example.com')::int as real_interviews_completed,
      (select count(*) from answers a join users u on u.id = a.user_id
         where a.llm_provider <> 'mock' and u.email not like 'bench+%@example.com')::int as real_answers_scored,
      (select percentile_cont(0.5)  within group (order by a.ttft_ms) from answers a join users u on u.id = a.user_id
         where a.llm_provider <> 'mock' and a.ttft_ms is not null and u.email not like 'bench+%@example.com') as ttft_p50_ms,
      (select percentile_cont(0.95) within group (order by a.ttft_ms) from answers a join users u on u.id = a.user_id
         where a.llm_provider <> 'mock' and a.ttft_ms is not null and u.email not like 'bench+%@example.com') as ttft_p95_ms,
      (select percentile_cont(0.95) within group (order by a.total_ms) from answers a join users u on u.id = a.user_id
         where a.llm_provider <> 'mock' and a.total_ms is not null and u.email not like 'bench+%@example.com') as total_p95_ms
  `)) as unknown as Record<string, unknown>[];
  const r = rows[0] ?? {};
  return {
    usersTotal: num(r.users_total),
    questionsInBank: num(r.questions_in_bank),
    interviewsCompletedAll: num(r.interviews_completed_all),
    real: {
      usersWithCompletedInterviews: num(r.real_users_with_completed),
      completedInterviews: num(r.real_interviews_completed),
      answersScoredByRealLlm: num(r.real_answers_scored),
      ttftP50Ms: num(r.ttft_p50_ms),
      ttftP95Ms: num(r.ttft_p95_ms),
      answerTotalP95Ms: num(r.total_p95_ms),
    },
  };
}
