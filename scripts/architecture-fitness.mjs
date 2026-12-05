import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const roots = ['apps','packages','workers'];
const files = [];
async function walk(dir){ for(const e of await readdir(dir,{withFileTypes:true})){ const p=path.join(dir,e.name); if(e.isDirectory()) await walk(p); else if(/\.(ts|js)$/.test(e.name)) files.push(p); }}
for(const r of roots) await walk(r);
const rules = [
  { where: /^apps\/web\//, forbidden: /(?:from\s*['\"][^'\"]*repositories\/src|import\s*\([^)]*repositories\/src|D1DatabaseLike)/, reason: 'UI must not import persistence adapters directly' },
  { where: /^packages\/platform-kernel\//, forbidden: /packages\/domain|repositories\/src/, reason: 'Kernel must not depend on domain or persistence' },
  { where: /^packages\/offline\//, forbidden: /PAYMENT_CONFIRMED|LEDGER_ENTRY_POSTED/, reason: 'Offline layer must not manufacture financial finality' },
  { where: /^apps\/web\/src\/(?:group-onboarding-intake|register-capture-ui|voice-onboarding-ui)\.js$|^packages\/application\/src\/group-onboarding-commit\.ts$/, forbidden: /HistoricalImportService|group-reconstitution/, reason: 'Onboarding flow must use canonical owner APIs only' },
  { where: /^apps\/web\/src\/(?:startup-guard|nomodule-fallback)\.js$/, forbidden: /(?:^|[^\w$])(?:const|let)\s+|=>|`|\?\./, reason: 'Classic bootstrap guards must stay pure ES5', stripLineComments: true }
];
const violations=[];
for(const f of files){
  const rel=f.replaceAll('\\','/');
  const txt=await readFile(f,'utf8');
  for(const r of rules){
    const inspected=r.stripLineComments?txt.replace(/\/\/[^\n]*/g,''):txt;
    if(r.where.test(rel)&&r.forbidden.test(inspected)) violations.push(`${f}: ${r.reason}`);
  }
  if(rel==='workers/api/src/index.ts'){
    const fiscIdx=txt.indexOf('if(fiscalibrePath(url.pathname))return fiscalibreFetch(request,env);');
    const hstsIdx=txt.indexOf('withProgressiveHsts(request,');
    if(fiscIdx<0||(hstsIdx>=0&&fiscIdx>hstsIdx)) violations.push(`${f}: Fiscalibre dispatch must remain before Eco HSTS/handlers`);
  }
}
if(violations.length){ console.error(violations.join('\n')); process.exit(1); }
console.log(`Architecture fitness OK (${files.length} source files scanned)`);
