import {readFile,readdir,writeFile} from 'node:fs/promises';import {join,resolve} from 'node:path';
import {presentationReadiness} from '../lib/prospect-presentation.mjs';
const root=resolve(process.env.HALL_ASSET_DIR||'apps/backend/packages/api/private/hall-assets'),dir=join(root,'prospects/records');
const images=new Map(JSON.parse(await readFile('data/prospects-100/prepared-original-images.json','utf8')).filter(i=>i.variants?.length===3).map(i=>[i.sourceUrl,i]));
const refs=new Map(JSON.parse(await readFile('data/prospects-100/reference-downloads.json','utf8')).map(r=>[r.sourceUrl,r]));let attached=0,flagged=0;
const exclusions=JSON.parse(await readFile('data/prospects-100/image-review-exclusions.json','utf8')); 
for(const file of (await readdir(dir)).filter(f=>f.endsWith('.json'))){const r=JSON.parse(await readFile(join(dir,file),'utf8'));
 for(const p of r.products){const original=p.image?.reference;const image=images.get(original?.sourceUrl),ref=refs.get(original?.sourceUrl);
 const excluded=exclusions.find(e=>e.restaurant===r.id&&e.sha256===ref?.sha256);
 if(excluded){p.image={...p.image,status:'flagged',reason:excluded.reason,reviewedBy:excluded.reviewedBy};flagged++;}
 else if(image&&ref?.asset){p.image={...image,reference:{...original,asset:ref.asset,sha256:ref.sha256,width:ref.width,height:ref.height,usable:ref.usable},draft:true};attached++;}
 else {p.image={...p.image,status:'flagged',reason:p.image?.pendingReference?'Dish photograph embedded in menu page; individual crop and product identity review pending':ref?.error?'Reference download failed; source URL retained':ref?.usable===false?'Reference too small for a reliable menu image':original?.sourceUrl?'Original photograph optimization pending':'No verified dish-specific original photograph found'};flagged++;}}
 r.readiness=presentationReadiness(r);await writeFile(join(dir,file),JSON.stringify(r,null,2)+'\n');}
console.log(JSON.stringify({attached,flagged}));
