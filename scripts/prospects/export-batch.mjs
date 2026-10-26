import {readdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {prepareProspect} from '../prepare-prospect.mjs';
import {presentationFingerprint} from '../lib/prospect-presentation.mjs';
const root=resolve(process.env.HALL_ASSET_DIR||'apps/backend/packages/api/private/hall-assets');
const dir=join(root,'prospects/records');const files=(await readdir(dir)).filter(f=>f.endsWith('.json'));let cursor=0,completed=0;
const failures=[];
async function work(){while(cursor<files.length){const file=files[cursor++];try{const record=JSON.parse(await readFile(join(dir,file),'utf8'));const fingerprint=presentationFingerprint(record);if(Object.keys(record.qr||{}).length===3&&Object.values(record.qr).every(q=>q.verified&&q.fingerprint===fingerprint)){completed++;continue;}await prepareProspect(join(dir,file),root,{qr:true});completed++;console.log(`${completed}/${files.length} QR sets verified: ${record.name}`);}catch(e){failures.push({file,error:e.message});console.error(file,e.message);}}}
await Promise.all([work(),work()]);
await writeFile('data/prospects-100/qr-export-report.json',JSON.stringify({at:new Date().toISOString(),total:files.length,completed,failures},null,2)+'\n');
if(failures.length)process.exitCode=1;
