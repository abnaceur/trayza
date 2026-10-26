import {readFile,writeFile} from 'node:fs/promises';
const plan=JSON.parse(await readFile('/onboarding/plan.json','utf8'));const results=[];
for(const r of plan.records){
 const response=await fetch('http://trayza-api:9000/hall/catalog/'+r.venue_id+'?vendor_id='+r.vendor_id);if(!response.ok)throw Error(r.id+' HTTP '+response.status());
 const c=await response.json(),v=c.vendors.find(v=>v.id===r.vendor_id);
 if(!v||v.name!==r.name||v.accepting_orders||v.review_status!=='draft')throw Error(r.id+' vendor state mismatch');
 if(c.items.length!==r.items.length||(c.references||[]).length!==r.imports.length)throw Error(r.id+' item count mismatch');
 const actual=new Map(c.items.map(i=>[i.id,i]));
 for(const i of r.items){const a=actual.get(i.id);if(!a||a.price_fils!==i.price_fils||a.name!==i.name||!!a.image!==!!i.image_id)throw Error(r.id+' item mismatch');}
 results.push({id:r.id,items:c.items.length,reviewEntries:(c.references||[]).length,passed:true});
}
console.log(JSON.stringify({restaurants:results.length,items:results.reduce((s,r)=>s+r.items,0),reviewEntries:results.reduce((s,r)=>s+r.reviewEntries,0),results},null,2));
