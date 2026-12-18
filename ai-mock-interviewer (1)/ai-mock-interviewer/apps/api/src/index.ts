import { app } from "./app.ts";
import { config } from "./config.ts";
import { getLLM } from "./llm/index.ts";

const llm = getLLM();
if (llm.isMock) console.warn("⚠ LLM_PROVIDER=mock: answers are scored by keyword overlap. Fine for development; not an AI evaluation.");

app.listen(config.port);
console.log(`Mock Interviewer API on http://localhost:${config.port} (LLM: ${llm.name}/${llm.model})`);
