const {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync}=require('node:fs');
const {resolve,join}=require('node:path');const {createHash,randomUUID}=require('node:crypto');
const {createStep,createWorkflow,StepResponse,WorkflowResponse}=require('@medusajs/framework/workflows-sdk');
const {createSellersStep}=require('@mercurjs/core/workflows');
const {ContainerRegistrationKeys}=require('@medusajs/framework/utils');
const {itemSchema}=require('../lib/menu-schema');const {readableAccent}=require('../lib/restaurant-theme');
const {menuReviewSnapshot}=require('../lib/menu-review');
const createSeller=createWorkflow({name:'research-native-create-seller',store:false},function(input){return new WorkflowResponse(createSellersStep(input.sellers));});
const sha=x=>createHash('sha256').update(x).digest('hex');
const step=createStep('research-native-location-import',async({record:r,planHash},{container})=>{
 const db=container.resolve(ContainerRegistrationKeys.PG_CONNECTION);
 const existing=await db('seller').where({id:r.seller_id}).first();
 if(existing){if(existing.metadata?.research_id!==r.id)throw Error('Seller identity conflict');}
 else await createSeller(container).run({throwOnError:true,input:{sellers:[{id:r.seller_id,name:r.name,handle:'restaurant-'+r.id,email:r.email,currency_code:'aed',status:'open',phone:r.phone,website_url:r.sourceUrl,description:r.address,metadata:{research_id:r.id,location_type:'restaurant',import_plan_hash:planHash,source_record:r.recordAsset,restaurant_authorization:'pending',contact_email_confirmed:!!r.contactEmail,source_url:r.sourceUrl}}]}});
 const result=await db.transaction(async trx=>{
  await trx.raw('select pg_advisory_xact_lock(hashtextextended(?,0))',['native-restaurant-import:'+r.id]);
  const old=await trx('hall_operation_audit').where({target_id:r.vendor_id,action:'restaurant.research_import'}).first();
  if(old){if(old.detail?.plan_hash!==planHash)throw Error('Import source changed; refusing to overwrite staff edits');return {id:r.id,venue_id:r.venue_id,vendor_id:r.vendor_id,seller_id:r.seller_id,skipped:true};}
  if(await trx('hall_venue').where({id:r.venue_id}).first())throw Error('Location already exists without import evidence');
  await trx('hall_venue').insert({id:r.venue_id,name:r.name,active:true});
  await trx('hall_venue_profile').insert({id:'hvp_'+sha(r.id).slice(0,24),venue_id:r.venue_id,name_ar:r.name,address:r.address,address_ar:r.address,support_email:r.contactEmail,accent_color:r.appearance.accent_color,ordering_open:false,closure_message:'Online ordering is not available yet.',table_delivery:false,pickup:true,price_tax_mode:'either'});
  await trx('hall_vendor').insert({id:r.vendor_id,venue_id:r.venue_id,seller_id:r.seller_id,active:true});
  await trx('hall_vendor_contract').insert({id:'hvc_'+sha(r.id).slice(0,24),venue_id:r.venue_id,vendor_id:r.vendor_id,contact_email:r.contactEmail,contract_reference:'research:'+r.id,position:0});
  await trx('hall_vendor_menu').insert({id:'hvm_'+sha(r.id).slice(0,24),venue_id:r.venue_id,vendor_id:r.vendor_id,name:r.name,name_ar:r.name,description:[r.address,r.phone].filter(Boolean).join(' · '),description_ar:r.address,cuisine:r.cuisine,cuisine_ar:r.cuisine,appearance:JSON.stringify({...r.appearance,theme_version:1}),closed:true,table_delivery:false,pickup:true});
  for(const a of r.assets)await trx('hall_food_asset').insert(a);
  for(const c of r.categories)await trx('hall_food_category').insert(c);
  for(let start=0;start<r.items.length;start+=100)await trx('hall_food_item').insert(r.items.slice(start,start+100).map(i=>({...i,modifiers:JSON.stringify(i.modifiers),allergens:JSON.stringify(i.allergens),dietary:JSON.stringify(i.dietary)})));
  if(r.imports.length)await trx('hall_menu_import').insert(r.imports);
  const snapshot=await menuReviewSnapshot(trx,r.vendor_id);
  await trx('hall_menu_review').insert({id:'hmr_'+sha(r.id).slice(0,24),venue_id:r.venue_id,vendor_id:r.vendor_id,status:'draft',content_hash:snapshot.hash,checklist:'{}',submitted_by:'deployment-console:restaurant-import',evidence_reference:r.recordAsset,review_note:'Imported from researched restaurant sources at the platform owner’s request. Confirm prices, tax, choices, Arabic text, image rights and restaurant authority before opening orders.'});
  await trx('hall_operation_audit').insert({id:'hoau_'+randomUUID(),venue_id:r.venue_id,actor_id:'deployment-console:restaurant-import',action:'restaurant.research_import',target_id:r.vendor_id,reason:'User requested all 100 researched restaurants as normal, administrator-manageable locations.',detail:JSON.stringify({plan_hash:planHash,source_record:r.recordAsset,source_products:r.sourceProductCount,items:r.items.length,review_entries:r.imports.length,assets:r.assets.length,ordering_open:false})});
  return {id:r.id,venue_id:r.venue_id,vendor_id:r.vendor_id,seller_id:r.seller_id,items:r.items.length,reviewEntries:r.imports.length,assets:r.assets.length,menuUrl:r.menuUrl,adminUrl:r.adminUrl};
 });return new StepResponse(result);
});
const importLocation=createWorkflow({name:'research-import-native-location',store:false},function(input){return new WorkflowResponse(step(input));});
module.exports.default=async function({container}){
 if(process.env.NODE_ENV!=='production'||process.env.HALL_WEB_ORIGIN!=='https://app.trayza.tech'||process.env.HALL_ENABLE_MOCK!=='false')throw Error('Expected Trayza production runtime');
 const bytes=readFileSync('/onboarding/plan.json'),plan=JSON.parse(bytes),planHash=sha(bytes),db=container.resolve(ContainerRegistrationKeys.PG_CONNECTION);if(plan.records.length!==100)throw Error('Expected 100 restaurants');
 const conflicts=[],totals={restaurants:0,items:0,reviewEntries:0,assets:0};
 for(const r of plan.records){
  if(!readableAccent(r.appearance.accent_color))throw Error('Unreadable accent '+r.id);
  const duplicate=await db('seller').whereNull('deleted_at').whereRaw('lower(name)=lower(?)',[r.name]).whereNot('id',r.seller_id).first();if(duplicate)conflicts.push(r.id);
  if(r.items.length+r.imports.length!==r.sourceProductCount)throw Error('Incomplete product conversion '+r.id);
  for(const item of r.items){const {vendor_id,...data}=item;itemSchema.parse(data);}
  for(const a of r.assets){const bytes=readFileSync('/onboarding/images/'+a.storage_key);if(sha(bytes)!==a.content_hash||bytes.length!==a.bytes)throw Error('Image checksum mismatch');}
  totals.restaurants++;totals.items+=r.items.length;totals.reviewEntries+=r.imports.length;totals.assets+=r.assets.length;
 }
 if(conflicts.length)throw Error('Existing seller conflicts: '+conflicts.join(', '));
 console.log(JSON.stringify({mode:process.env.HALL_RESEARCH_IMPORT_MODE||'check',planHash,...totals}));
 if(process.env.HALL_RESEARCH_IMPORT_MODE!=='apply')return;
 const assetRoot=process.env.HALL_ASSET_DIR;if(!assetRoot||!assetRoot.startsWith('/data/'))throw Error('Persistent production media storage required');const results=[];
 for(const r of plan.records){
  for(const a of r.assets){const target=join(assetRoot,a.storage_key);if(existsSync(target)&&sha(readFileSync(target))!==a.content_hash)throw Error('Storage collision');if(!existsSync(target))copyFileSync('/onboarding/images/'+a.storage_key,target);}
  const recordPath=resolve(assetRoot,r.recordAsset);mkdirSync(resolve(recordPath,'..'),{recursive:true});if(!existsSync(recordPath))writeFileSync(recordPath,JSON.stringify(r.sourceRecord));
  const {result}=await importLocation(container).run({throwOnError:true,input:{record:r,planHash}});results.push(result);console.log(`${results.length}/100 ${r.name}`);
 }
 writeFileSync(join(assetRoot,'restaurant-imports/2026-10-23/native-import-result.json'),JSON.stringify({planHash,at:new Date().toISOString(),totals,results},null,2));
};
