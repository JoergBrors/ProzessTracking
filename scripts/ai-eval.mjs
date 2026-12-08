// The model check of the assistant on the command line; the same cases are in the application under "Assistent" → "Modell prüfen".
// PT_AI_KIND=foundry|openai|gemini PT_AI_ENDPOINT=... PT_AI_KEY=... PT_AI_MODEL=... node scripts/ai-eval.mjs
import { EVAL_CASES, evaluate } from '../dist/service/ai/eval.js';

const { PT_AI_KIND: kind, PT_AI_ENDPOINT: endpoint, PT_AI_KEY: key, PT_AI_MODEL: model } = process.env;
if (!kind || !key || !model) { console.error('PT_AI_KIND, PT_AI_KEY und PT_AI_MODEL setzen (bei Foundry auch PT_AI_ENDPOINT).'); process.exit(2); }
let failed = 0;
for (let i = 0; i < EVAL_CASES.length; i++) {
  const r = await evaluate(fetch, { kind, endpoint }, { value: key, type: 'key' }, model, i);
  failed += r.passed ? 0 : 1;
  console.log(`${r.passed ? 'OK ' : 'NEIN'} ${r.name}: ${r.tools} (${r.input}/${r.output} Token, ${r.seconds} s) ${r.problem}`);
}
process.exit(failed ? 1 : 0);
