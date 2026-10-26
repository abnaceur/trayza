import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
const root=resolve(process.env.HALL_ASSET_DIR||'apps/backend/packages/api/private/hall-assets');
const files=(await readdir(join(root,'prospects/records'))).filter(f=>f.endsWith('.json'));
const records=await Promise.all(files.map(f=>readFile(join(root,'prospects/records',f),'utf8').then(JSON.parse)));
const seen=new Map(),results=[];
for(const r of records)for(const p of r.products){if(p.image?.status!=='draft-original')continue;const im=p.image;let result=seen.get(im.sourceSha256);
 if(!result){result={sha256:im.sourceSha256,passed:false};try{
 const bytes=await readFile(join(root,im.masterAsset));if(createHash('sha256').update(bytes).digest('hex')!==im.sourceSha256)throw Error('Original hash mismatch');
 const original=await sharp(bytes).metadata();const swapped=[5,6,7,8].includes(original.orientation);const w=swapped?original.height:original.width,h=swapped?original.width:original.height;
 for(const v of im.variants){const m=await sharp(join(root,v.asset)).metadata();if(m.format!=='webp'||m.width!==v.width||m.height!==v.height||m.width>w||m.height>h||Math.abs(m.width/m.height-w/h)>2/m.height)throw Error('Variant dimensions or aspect ratio mismatch');}
 if(im.aiGenerated!==false||im.processing!=='orientation-and-proportional-resize-only'||!im.reference?.sourceUrl)throw Error('Missing original-only provenance');result.passed=true;
 }catch(e){result.error=e.message;}seen.set(im.sourceSha256,result);}
 results.push({restaurant:r.id,product:p.id,...result});}
await writeFile('data/prospects-100/original-image-validation.json',JSON.stringify({checkedAt:new Date().toISOString(),products:results.length,uniqueOriginals:seen.size,passed:results.filter(r=>r.passed).length,failed:results.filter(r=>!r.passed)},null,2));
console.log({products:results.length,uniqueOriginals:seen.size,failed:results.filter(r=>!r.passed).length});if(results.some(r=>!r.passed))process.exitCode=1;
