import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
test("vendor payment workspace is scoped, read-only until enabled, and responsive",async({page})=>{
 const account=JSON.parse(readFileSync(".hall-secrets/al-wahda-mall-accounts.json","utf8")).find((a:any)=>a.email==="papa-johns@al-wahda-mall.hall.example");
 await page.goto("http://127.0.0.1:7101/seller/login");
 await page.locator('input[name="email"]').fill(account.email);await page.locator('input[name="password"]').fill(account.password);
 await page.getByRole("button",{name:"Log in",exact:true}).click();
 await page.getByText("Papa Johns — Al Wahda Mall",{exact:true}).click();
 await page.goto("/payments?venue_id=hall_al_wahda_mall&vendor_id=hv_wahda_papa-johns");
 await expect(page.getByRole("heading",{name:"Configuration history"})).toBeVisible();
 await expect(page.getByRole("heading",{name:"Mall payment policy"})).toHaveCount(0);
 const response=await page.evaluate(async()=>{const r=await fetch("/api/staff/payments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({venue_id:"hall_al_wahda_mall",vendor_id:"hv_wahda_papa-johns"})});const data=await r.json();return {status:r.status,canActivate:data.can_activate,vendors:data.configurations?.map((c:any)=>c.vendor_id)};});
 expect(response.status).toBe(200);expect(response.canActivate).toBe(false);expect(response.vendors.every((v:string)=>v==="hv_wahda_papa-johns")).toBe(true);
 for(const width of [360,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
 await page.getByRole("button",{name:"العربية",exact:true}).click();await expect(page.locator("main")).toHaveAttribute("dir","rtl");
 await expect(page.getByRole("button",{name:"تفعيل",exact:true})).toHaveCount(0);
});
