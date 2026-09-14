import {test,expect} from "@playwright/test";
test("bank evidence workspace explains manual review and fits mobile and desktop",async({page})=>{
 await page.route("**/api/staff/*",async route=>{
  const operation=route.request().url().split("/").pop();
  if(operation==="access")return route.fulfill({json:{venues:[{id:"test",name:"Test mall",name_ar:"قاعة اختبار"}],assignments:[{role:"venue_admin",venueId:"test"}]}});
  if(operation==="bank-settlements")return route.fulfill({json:{records:[{id:"test-bank",reference:"Test credit",amount_fils:4200,status:"pending",evidence_reference:"restricted:"+"a".repeat(250),evidence_sha256:"b".repeat(64),recorded_by:"user:creator"}],statements:[{id:"test-statement",configuration_id:"test-configuration",reference:"Test statement",net_fils:4200}]}});
  return route.fulfill({status:403,json:{code:"TEST_WRITES_DISABLED"}});
 });
 await page.goto("/bank-settlements");
 await expect(page.getByText("Awaiting independent review",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Use this statement",exact:true}).click();
 await expect(page.getByLabel("Configuration ID",{exact:true})).toHaveValue("test-configuration");
 await expect(page.getByRole("button",{name:"Evidence checked: verify",exact:true})).toBeDisabled();
 for(const width of [360,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);}
 await page.getByRole("button",{name:"العربية",exact:true}).click();
 await expect(page.locator("main")).toHaveAttribute("dir","rtl");
 await page.setViewportSize({width:360,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
