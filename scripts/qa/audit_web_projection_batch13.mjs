// Node 24+ offline test of the original TypeScript view mapper, not React/browser UI.
import { registerHooks } from 'node:module';
import { existsSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const source = realpathSync(process.argv[2] || 'web/src/lib');
const qa = dirname(fileURLToPath(import.meta.url));
registerHooks({resolve(spec, context, next) {
  if (spec.startsWith('./') && context.parentURL?.startsWith(pathToFileURL(source).href+'/')) {
    const u = new URL(spec+'.ts',context.parentURL);
    if (existsSync(fileURLToPath(u))) return next(u.href,context);
  }
  return next(spec,context);
}});
const { fromVerification } = await import(pathToFileURL(resolve(source,'verifyResult.ts')).href);
const report = JSON.parse(readFileSync(resolve(qa,'reports/historical/contract_runtime_batch13.json'),'utf8'));
const rows = report.scoring.rows.map(({id,actual}) => {
  const r=fromVerification({
    entity_type:actual.entity_type, entity_value:'0000000000',
    credit_score:actual.credit_score,risk_level:actual.risk_level,graph_depth:actual.graph_depth,trigger_sos:actual.trigger_sos,
    penalties:{graph_penalty:actual.graph_penalty,community_penalty:actual.community_penalty,psychology_penalty:0,image_penalty:0},
    detected_patterns:[],detected_tactics:[],extracted_entities:{},what_if_scenarios:[],is_whitelisted:false
  });
  return {id,score:r.score,risk:r.risk.level,graph_penalty:r.penalties.graph_penalty,sos:r.sos,pass:r.score===actual.credit_score&&r.risk.level===actual.risk_level&&r.penalties.graph_penalty===actual.graph_penalty&&r.sos===actual.trigger_sos};
});
const files=['verifyResult.ts','risk.ts','phone.ts','verifyInput.ts'].map(n=>({name:n,sha256:createHash('sha256').update(readFileSync(resolve(source,n))).digest('hex')}));
const result={scope:'ORIGINAL_TYPESCRIPT_VIEW_MAPPER_REPLAY_OF_OFFLINE_API_FIELDS_NOT_BROWSER',node:process.version,source_files:files,checks:rows.length,passed:rows.filter(r=>r.pass).length,rows,web_browser:'NOT_RUN',production_writes:0};
writeFileSync(resolve(qa,'reports/historical/web_projection_batch13.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
if(rows.some(r=>!r.pass)) process.exitCode=1;
