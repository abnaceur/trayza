import {chromium} from '@playwright/test';import {writeFile,mkdir} from 'node:fs/promises';
const browser=await chromium.launch({args:['--no-sandbox']});const output=[];
try{for(const [name,id,url,type] of [['Tasha Restaurant','tasha-restaurant','https://www.tasharestaurant.com/menu','tasha'],['Kanhas Veg Restaurant','kanhas-veg-restaurant','https://kanhasrestaurant.com/menu','kanha']]){
 const page=await browser.newPage();await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});await page.waitForTimeout(3000);const selector=type==='tasha'?'button[data-loc="client/src/pages/MenuPage.tsx:91"]':'[role="tab"]';const categories=await page.locator(selector).allTextContents();const directory='apps/backend/packages/api/private/hall-assets/prospects/research/'+id+'/full-menu';await mkdir(directory,{recursive:true});const items=[];
 for(let index=0;index<categories.length;index++){
  await page.locator(selector).nth(index).click();await page.waitForTimeout(150);await writeFile(`${directory}/category-${index}.html`,await page.content());
  const entries=await page.evaluate(type=>[...document.querySelectorAll(type==='tasha'?'h3[data-loc="client/src/pages/MenuPage.tsx:137"]':'[role="tabpanel"][data-state="active"] h3')].map(h=>{
   const card=type==='tasha'?h.parentElement.parentElement.parentElement:h.parentElement.parentElement.parentElement.parentElement;
   const text=card.innerText;const match=text.match(/(?:AED\s*([\d.]+)|([\d.]+)\s*AED)/);if(!match)throw Error('Missing price: '+h.textContent);
   return {name:h.textContent.trim(),priceFils:Math.round(Number(match[1]||match[2])*100),description:card.querySelector('p')?.textContent||'',imageUrl:card.querySelector('img')?.src||null};
  }),type);
  items.push(...entries.map(e=>({...e,category:categories[index],sourceUrl:url,extraction:'official-category-tab-card'})));console.log(name,categories[index],entries.length);
 }
 output.push({name,id,sourceUrl:url,status:'complete',sourceKind:'official-web-menu',items,notes:'Every published menu category tab inspected; duplicate featured cards excluded.'});await page.close();
}}finally{await browser.close();}
await writeFile('data/prospects-100/category-menu-imports.json',JSON.stringify(output,null,2));
