import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { presentationReadiness } from '../lib/prospect-presentation.mjs';
const root=resolve(process.env.HALL_ASSET_DIR || 'apps/backend/packages/api/private/hall-assets');
const directory=join(root,'prospects/records');await mkdir(directory,{recursive:true});
const origin=new URL(process.env.HALL_PROSPECT_ORIGIN || 'http://127.0.0.1:3100');
if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/')throw new Error('Preview origin required');
const research=JSON.parse(await readFile('data/prospects-100/research.json','utf8'));
const official=JSON.parse(await readFile('data/prospects-100/official-menu-cards.json','utf8'));
let delivery=[];try{delivery=JSON.parse(await readFile('data/prospects-100/delivery-menus.json','utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
const brands=JSON.parse(await readFile('data/prospects-100/brand-evidence.json','utf8'));
const brandReviews=JSON.parse(await readFile('data/prospects-100/brand-review.json','utf8'));
const sha=(s)=>createHash('sha256').update(s).digest('hex');
const dark=(c)=>{const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return 1.05/(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722+.05)>=4.5;};
const summary=[];
for(const r of research){
 const o=official.find(x=>x.name===r.name);
 const d=delivery.find(x=>x.name===r.name&&x.items?.length&&x.name!=='Al Farah');
 // Do not promote parser guesses, advertisements or another city's menu into products.
 const sourceItems=o?.items || d?.items || r.items.filter(i=>['public-menu-json','schema-org'].includes(i.extraction) || ['Al Afiya Maghribi','Fiamma Restaurant and Grills','Villa Toscana','Transilvania Cafe','Otoro'].includes(r.name));
 const unique=[...new Map(sourceItems.filter(i=>i.name!==r.name).map(i=>[i.name+'|'+i.category+'|'+i.priceFils,i])).values()];
 const products=unique.map(i=>({id:sha(r.id+'|'+i.name+'|'+i.category+'|'+i.priceFils).slice(0,24),name:i.name,category:i.category,priceFils:i.priceFils,description:i.description||'',priceNote:i.priceNote||'', ...(i.priceFils===null?{priceReason:'Source omits a fixed price or requires choices'}:{}),sourceUrl:i.sourceUrl, optionsRequireReview:i.optionsRequireReview || false, priceOptions:i.priceOptions||[], image:{status:'flagged',reason:i.imageUrl?'Original source image awaiting download and framing':'No verified dish-specific reference image collected', ...(i.imageUrl?{reference:{sourceUrl:i.imageUrl,sourcePage:i.sourceUrl,usable:null,rightsEvidence:null,analysis:null}}:{})}}));
 if(/embedded dish photo/i.test(o?.notes || '')) {
  for(const product of products){if(product.image.reference)continue;product.image.reason='Menu contains embedded dish photographs; product-specific reference and crop review pending';product.image.pendingReference={menuPageUrl:product.sourceUrl};}
 }
 const palette=(r.brandColors||[]).filter(c=>/^#[0-9a-f]{6}$/i.test(c)&&!/^#([0-9a-f])\1{5}$/i.test(c)&&dark(c));
 const primary=palette[0]||'#245b46';
 const record={schemaVersion:1,id:r.id,name:r.name,demo:true,previewUrl:new URL(`/prospects/${r.id}`,origin).href,location:r.location,cuisine:r.cuisine,
  locationEvidence:r.locationEvidence,contacts:[...(r.phone?[{kind:'phone',value:r.phone,sourceUrl:r.sourceUrl}]:[]),...(r.contacts||[])],
  brand:{primary,secondary:palette[1]||'#b69b6c',background:'#f6f4ef',font:'serif',sourceUrl:r.sourceUrl,status:palette.length?'source-colors-review-pending':'brand-research-pending',colorCandidates:r.brandColors||[],logoRightsEvidence:null},
  menu:{sourceUrl:o?.sourceUrl||d?.source?.url||products[0]?.sourceUrl||r.sourceUrl,importedAt:products.length?new Date().toISOString():null,coverage:(o?o.status==='complete':d?.coverage==='complete')?'complete':products.length?'partial':'pending',expectedProductCount:(o?o.status==='complete':d?.coverage==='complete')?products.length:null,sourceKind:o?.sourceKind||(d?'published-delivery-menu':'published-source'),branch:o?null:d?.branch||null,notes:o?.notes||(d?'All dishes in the published delivery-menu snapshot. In-restaurant prices and current availability require restaurant confirmation.':'Demonstration only. Complete branch menu, options, price applicability and current availability require verification.')},
  products,imagePolicy:{mode:'original-only',draft:true},research:{sources:r.sources,menuSources:r.menuSources,errors:r.errors,parserCandidates:r.items.length},validation:{},restaurantAuthorization:null,
 };
 const brand=brands.find(b=>b.id===r.id&&b.status==='source-derived-draft');
 if(brand)record.brand={...record.brand,...brand,status:'source-derived-draft',reviewedBy:null,...brandReviews[r.id]};
 let previous;try{previous=JSON.parse(await readFile(join(directory,r.id+'.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(previous){record.qr=previous.qr;record.validation=previous.validation;
  // Retain image work and evidence when the imported product identity is unchanged.
  for(const p of record.products){const old=previous.products.find(x=>x.id===p.id);if(old?.image&&old.image.reference?.sourceUrl===p.image.reference?.sourceUrl)p.image=old.image;}
  if(JSON.stringify(previous.products)===JSON.stringify(record.products)&&previous.menu.sourceUrl===record.menu.sourceUrl&&previous.menu.coverage===record.menu.coverage)record.menu.importedAt=previous.menu.importedAt;
  record.contacts=[...new Map([...record.contacts,...(r.selectedBranch?[]:previous.contacts)].map(c=>[c.kind+'|'+c.value,c])).values()];
 }
 record.readiness=presentationReadiness(record);
 await writeFile(join(directory,r.id+'.json'),JSON.stringify(record,null,2)+'\n');
 summary.push({id:r.id,name:r.name,location:r.location,sourceUrl:r.sourceUrl,previewUrl:record.previewUrl,products:products.length,phone:r.phone||null,presentationReady:record.readiness.presentationReady,blockers:record.readiness.blockers});
}
await writeFile('data/prospects-100/manifest.json',JSON.stringify({researchedAt:new Date().toISOString(),scope:'100 new Abu Dhabi restaurant locations outside malls; existing project restaurants excluded',count:summary.length,restaurants:summary},null,2)+'\n');
console.log(JSON.stringify({records:summary.length,products:summary.reduce((n,r)=>n+r.products,0),withMenus:summary.filter(r=>r.products).length,directory},null,2));
