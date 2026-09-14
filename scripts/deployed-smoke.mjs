import {deployedSmoke} from "./lib/deployed-smoke.mjs";
try {
  const result=await deployedSmoke(process.argv[2],process.argv[3]);
  console.log(JSON.stringify(result,null,2));process.exitCode=result.passed?0:1;
} catch {console.error("Usage: npm run test:deployed -- https://customer.example https://api.example (registered HTTPS origins required)");process.exitCode=1;}
