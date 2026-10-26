import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {presentationReadiness,presentationFingerprint} from '../lib/prospect-presentation.mjs';
const root=resolve(process.env.HALL_ASSET_DIR||'apps/backend/packages/api/private/hall-assets'),dir=join(root,'prospects/records');
const checks=JSON.parse(await readFile('data/prospects-100/preview-validation.json','utf8'));const rows=[];
const normalize=s=>s.toLowerCase().replaceAll('&','and').replace(/[^a-z0-9]/g,'');
const excluded=new Set(['Eat & Drink']);for(const name of ['reem-mall','al-wahda-mall'])for(const r of JSON.parse(await readFile(`data/${name}.json`,'utf8')).restaurants)excluded.add(r.name);
const excludedNames=new Set([...excluded].map(normalize));const seen=new Set();
for(const file of (await readdir(dir)).filter(f=>f.endsWith('.json')).sort()){
 const r=JSON.parse(await readFile(join(dir,file),'utf8'));if(excludedNames.has(normalize(r.name))||seen.has(normalize(r.name)))throw Error('Existing or duplicate restaurant: '+r.name);seen.add(normalize(r.name));
 const check=checks.find(c=>c.id===r.id&&c.fingerprint===presentationFingerprint(r));if(!check?.passed)throw Error('Preview checks missing: '+r.name);
 if(r.validation.preview?.scope?.startsWith('Public HTTPS')!==true||r.validation.mobile?.reviewedBy!=='Codex')throw Error('Final review not applied: '+r.name);
 r.readiness=presentationReadiness(r);await writeFile(join(dir,file),JSON.stringify(r,null,2)+'\n');
 const phone=r.contacts.find(c=>c.kind==='phone');
 rows.push({id:r.id,name:r.name,location:r.location,cuisine:r.cuisine,phone:phone?.value||'',phoneSource:phone?.sourceUrl||'',images:r.products.filter(p=>p.image?.status==='draft-original').length,imagesFlagged:r.products.filter(p=>p.image?.status==='flagged').length,sourceUrl:r.locationEvidence.url,previewUrl:r.previewUrl,products:r.products.length,menuStatus:r.menu.coverage,menuSource:r.menu.sourceUrl,qrDesigns:Object.values(r.qr||{}).filter(q=>q.verified&&q.fingerprint===presentationFingerprint(r)).length,presentationReady:r.readiness.presentationReady,blockers:r.readiness.blockers});
}
if(rows.length!==100)throw Error(`Expected 100, found ${rows.length}`);
const stats={count:rows.length,withContact:rows.filter(r=>r.phone).length,products:rows.reduce((n,r)=>n+r.products,0),withMenuSelections:rows.filter(r=>r.products).length,originalImages:rows.reduce((n,r)=>n+r.images,0),imagesFlagged:rows.reduce((n,r)=>n+r.imagesFlagged,0),verifiedQrDesigns:rows.reduce((n,r)=>n+r.qrDesigns,0),mobileLayoutChecks:checks.filter(c=>rows.some(r=>r.id===c.id)&&c.passed).length,presentationReady:rows.filter(r=>r.presentationReady).length};
const report={at:new Date().toISOString(),scope:'100 new Abu Dhabi restaurant locations outside malls; existing project restaurants excluded',...stats,restaurants:rows};
await writeFile('data/prospects-100/manifest.json',JSON.stringify(report,null,2)+'\n');
const columns=['name','location','cuisine','phone','phoneSource','sourceUrl','previewUrl','products','menuStatus','menuSource','qrDesigns','presentationReady','blockers'];
const cell=v=>'"'+String(Array.isArray(v)?v.join('; '):v).replaceAll('"','""')+'"';
await writeFile('data/prospects-100/restaurants.csv','\uFEFF'+columns.join(',')+'\r\n'+rows.map(r=>columns.map(c=>cell(r[c])).join(',')).join('\r\n')+'\r\n');console.log(JSON.stringify(stats,null,2));
