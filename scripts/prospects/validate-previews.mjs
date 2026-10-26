import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {chromium} from '@playwright/test';
import {presentationFingerprint} from '../lib/prospect-presentation.mjs';
const root=resolve(process.env.HALL_ASSET_DIR||'apps/backend/packages/api/private/hall-assets');
const dir=join(root,'prospects/records'), out=join(root,'prospects/validation');await mkdir(out,{recursive:true});
const origin=process.env.DEMO_VALIDATE_ORIGIN||'https://app.trayza.tech',version=2;
const browser=await chromium.launch({args:['--no-sandbox']});const results=[];
let previous=[];try{previous=JSON.parse(await readFile('data/prospects-100/preview-validation.json','utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
try{for(const file of (await readdir(dir)).filter(f=>f.endsWith('.json')).sort()){
 const r=JSON.parse(await readFile(join(dir,file),'utf8'));const old=previous.find(p=>p.id===r.id&&p.fingerprint===presentationFingerprint(r)&&p.version===version&&p.origin===origin&&p.passed);if(old){results.push(old);continue;}
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const url=new URL(new URL(r.previewUrl).pathname,origin).href;
 const result={id:r.id,name:r.name,url:r.previewUrl,testedUrl:url,origin,version,fingerprint:presentationFingerprint(r),at:new Date().toISOString(),passed:false};
 try{const response=await page.goto(url,{waitUntil:'networkidle',timeout:45000});
 if(response.status()!==200||await page.locator('[data-prospect-id]').getAttribute('data-prospect-id')!==r.id||await page.locator('h1').innerText()!==r.name)throw Error('Wrong preview destination');
 if(await page.locator('article').count()!==r.products.length)throw Error('Product count mismatch');
 for(const width of [390,320]){await page.setViewportSize({width,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error(`Horizontal overflow at ${width}px`);}
 const anchors=await page.locator('nav[aria-label="Menu categories"] a').evaluateAll(as=>as.map(a=>a.getAttribute('href')));
 if(!await page.evaluate(hrefs=>hrefs.every(h=>document.querySelector(h)),anchors))throw Error('Missing category target');
 await page.setViewportSize({width:390,height:844});result.screenshotAssets=[];
 for(const [position,index] of [['top',null],['first',0],['middle',Math.floor(r.products.length/2)]]){
  if(index!==null)await page.locator('article').nth(index).scrollIntoViewIfNeeded();else await page.evaluate(()=>scrollTo(0,0));
  await page.waitForTimeout(100);
  await page.locator('article img').evaluateAll(async imgs=>{await Promise.all(imgs.filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}).map(i=>i.decode()));});
  const asset=`prospects/validation/${r.id}-${position}.png`;await page.screenshot({path:join(root,asset)});result.screenshotAssets.push(asset);
 }
 result.screenshotAsset=result.screenshotAssets[0];result.passed=true;result.httpStatus=response.status();result.productCount=r.products.length;result.widths=[390,320];result.categoryAnchors=anchors.length;
 }catch(e){result.error=e.message;}finally{await page.close();}
 results.push(result);console.log(`${results.length}/100 ${result.passed?'PASS':'FAIL'} ${r.name}${result.error?': '+result.error:''}`);
 await writeFile('data/prospects-100/preview-validation.json',JSON.stringify(results,null,2)+'\n');
}}finally{await browser.close();}
await writeFile('data/prospects-100/preview-validation.json',JSON.stringify(results,null,2)+'\n');
if(results.some(r=>!r.passed))process.exitCode=1;
