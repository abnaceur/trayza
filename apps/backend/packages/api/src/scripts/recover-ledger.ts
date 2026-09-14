import type {ExecArgs} from '@medusajs/framework/types';
import {backfillLedger} from '../workflows/backfill-ledger';
export default async function recover({container}:ExecArgs){let posted=0;do{const {result}=await backfillLedger(container).run({throwOnError:true,input:{limit:1000}});posted=result.posted;}while(posted);container.resolve('logger').info('Paid-order ledger recovery completed');}
