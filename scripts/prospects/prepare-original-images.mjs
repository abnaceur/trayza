import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import sharp from 'sharp';
const root=resolve(process.env.HALL_ASSET_DIR||'apps/backend/packages/api/private/hall-assets');
const refs=JSON.parse(await readFile('data/prospects-100/reference-downloads.json','utf8')).filter(r=>r.asset&&r.usable);
const output='data/prospects-100/prepared-original-images.json';let old=[];try{old=JSON.parse(await readFile(output,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
const results=new Map(old.map(r=>[r.sourceUrl,r]));let cursor=0,done=0;sharp.concurrency(1);
async function work(){while(cursor<refs.length){const r=refs[cursor++];let cached=results.get(r.sourceUrl);if(cached?.variants?.length){try{await Promise.all(cached.variants.map(v=>access(join(root,v.asset))));done++;continue;}catch{}}
 try{const dir=join(root,'prospects/original-display',r.sha256);await mkdir(dir,{recursive:true});const variants=[];
 for(const width of [320,640,1024]){const asset=`prospects/original-display/${r.sha256}/${width}.webp`;const info=await sharp(join(root,r.asset)).rotate().resize({width,height:width,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toFile(join(root,asset));variants.push({asset,width:info.width,height:info.height,format:'webp'});}
 results.set(r.sourceUrl,{sourceUrl:r.sourceUrl,sourceSha256:r.sha256,masterAsset:r.asset,variants,aiGenerated:false,status:'draft-original',processing:'orientation-and-proportional-resize-only',framing:'contain-full-dish',restaurantAuthorization:null,usageInstruction:'User requested original images, cropped/framed for the demonstration; no AI regeneration',processedAt:new Date().toISOString()});
 }catch(e){results.set(r.sourceUrl,{sourceUrl:r.sourceUrl,error:e.message});}
 done++;if(done%100===0){console.log(done+'/'+refs.length+' originals optimized');await writeFile(output,JSON.stringify([...results.values()],null,2));}
}}
await Promise.all([work(),work(),work(),work()]);await writeFile(output,JSON.stringify([...results.values()],null,2));console.log('Complete',results.size);
