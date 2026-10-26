import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from '@playwright/test';
const rows=JSON.parse(await readFile('data/prospects-100/research.json','utf8'));
const wanted=new Set(['Tasha Restaurant','Manpasand Kitchen','Chaat Chaska','Bab Al Fkamah','Himalayan Palace Restaurant and Grill','Kanhas Veg Restaurant','Cacti Restaurant','Levant Oriental','Green Darbar Restaurant & Sweets','Italy Touch']);
const browser=await chromium.launch({args:['--no-sandbox']});
try {for(const r of rows.filter(r=>wanted.has(r.name))){
 const page=await browser.newPage();const saved=[];const pending=[];const dir=resolve('apps/backend/packages/api/private/hall-assets/prospects/research',r.id);await mkdir(dir,{recursive:true});
 page.on('response',response=>{if(/menu|product|categor|api\//i.test(response.url())&&!/auth|login|token|analytics/i.test(response.url())&&response.headers()['content-type']?.includes('application/json'))pending.push((async()=>{try{const data=await response.text();if(data.length<5000000){const file=join(dir,`public-api-${saved.length}-${Date.now()}.json`);await writeFile(file,data);saved.push({url:response.url(),file});}}catch{}})());});
 try{await page.goto(r.sourceUrl,{waitUntil:'domcontentloaded',timeout:25000});await page.waitForTimeout(2500);await writeFile(join(dir,'rendered.html'),await page.content());const text=await page.locator('body').innerText();await writeFile(join(dir,'rendered.txt'),text);console.log(r.name,text.length,saved.map(s=>s.url));}catch(e){console.log(r.name,e.message.slice(0,120));}
 await Promise.allSettled(pending);await writeFile(join(dir,'public-api-sources.json'),JSON.stringify(saved,null,2));await page.close();
}}finally{await browser.close();}
