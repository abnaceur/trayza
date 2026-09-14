import type {MedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {createCheckoutAttempt} from '../../../../workflows/checkout-attempt';
import {processPayment} from '../../../../workflows/process-payment';
export async function POST(req:MedusaRequest,res:MedusaResponse){const credential=req.headers['x-hall-guest'];if(typeof credential!=='string')throw new MedusaError(MedusaError.Types.UNAUTHORIZED,'GUEST_SESSION_REQUIRED');const {result:attempt}=await createCheckoutAttempt(req.scope).run({throwOnError:true,input:{credential,data:req.body as any}});const {result}=await processPayment(req.scope).run({throwOnError:true,input:{attempt_id:attempt.id}});res.setHeader('Cache-Control','no-store');res.json(result);}
