import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const {records}=JSON.parse(await readFile('data/prospects-100/native-import/plan.json','utf8'));
const out='data/prospects-100/native-import';await mkdir(out+'/screenshots',{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox']});const results=[];let index=0;
await Promise.all(Array.from({length:3},async()=>{while(index<records.length){const r=records[index++],page=await browser.newPage({viewport:{width:390,height:844}});const result={id:r.id,menuUrl:r.menuUrl,passed:false};try{
 const redirect=await page.request.get('https://app.trayza.tech/prospects/'+r.id,{maxRedirects:0});if(redirect.status()!==302||redirect.headers().location!==r.menuUrl)throw Error('QR redirect mismatch');
 const response=await page.goto(r.menuUrl,{waitUntil:'networkidle',timeout:60000});if(response.status()!==200)throw Error('Page HTTP '+response.status());
 if((await page.locator('h1').innerText()).trim()!==r.name)throw Error('Wrong restaurant');
 if(!await page.getByText('Demonstration menu · Pending restaurant approval.',{exact:false}).count())throw Error('Missing draft notice');
 const discover=page.getByRole('link',{name:'Discover the menu'});if(await discover.evaluate(a=>getComputedStyle(a).color)!=='rgb(255, 255, 255)')throw Error('Menu button contrast');
 for(const width of [390,320]){await page.setViewportSize({width,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Overflow '+width);}
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/screenshots/'+r.id+'.png'});
 const image=page.locator('article img').first();if(await image.count()){await image.scrollIntoViewIfNeeded();await image.evaluate(img=>img.decode());}
 result.passed=true;
 }catch(e){result.error=e.message;}finally{await page.close();}results.push(result);console.log(results.length+'/100 '+(result.passed?'PASS ':'FAIL ')+r.name+(result.error?' '+result.error:''));await writeFile(out+'/live-validation.json',JSON.stringify(results,null,2));}}));
await browser.close();if(results.some(r=>!r.passed))process.exitCode=1;
