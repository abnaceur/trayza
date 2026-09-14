import {test} from "node:test";
import assert from "node:assert/strict";
import {httpsOrigin,deployedSmoke} from "../../scripts/lib/deployed-smoke.mjs";
test("deployed probes reject insecure origins and never follow login redirects as success",async()=>{
 for(const url of ["http://localhost:3100","https://user:pass@example.com","https://example.com/path","https://example.com?token=secret"]) assert.throws(()=>httpsOrigin(url));
 const result=await deployedSmoke("https://web.example","https://api.example",async()=>new Response(null,{status:302,headers:{location:"https://untrusted.example"}}));
 assert.equal(result.passed,false);assert.equal(result.checks.length,8);assert.equal(result.checks.every(c=>!c.passed),true);
});
test("deployed probes verify security headers, readiness and private surface isolation",async()=>{
 const result=await deployedSmoke("https://web.example","https://api.example",async(url,options)=>{
  assert.equal(options.redirect,"manual");
  const path=new URL(url).pathname;
  if(path==="/api/health"||path==="/hall/status")return Response.json({status:"ready"});
  if(path==="/hall/operations/payments"||path==="/store/products")return new Response(null,{status:404});
  if(path==="/api/staff/access")return new Response(null,{status:401});
  return new Response("page",{headers:{"strict-transport-security":"max-age=31536000","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"frame-ancestors 'none'","cache-control":"no-store"}});
 });assert.equal(result.passed,true);
});
