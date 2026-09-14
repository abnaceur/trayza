import type {MedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {guestAttempt} from '../../../../lib/payments/guest-attempt';
import {processPayment} from '../../../../workflows/process-payment';
import {mockPaymentOutcome} from '../../../../workflows/mock-payment';
export async function POST(req:MedusaRequest,res:MedusaResponse){const b=req.body as any,a=await guestAttempt(req.scope,req.headers['x-hall-guest'],b?.attempt_id);if(b?.mock_outcome){if(a.provider!=='mock'||!['captured','failed','cancelled'].includes(b.mock_outcome))throw new MedusaError(MedusaError.Types.INVALID_DATA,'INVALID_PAYMENT_COMMAND');await mockPaymentOutcome(req.scope).run({throwOnError:true,input:{attempt_id:a.id,outcome:b.mock_outcome}});}const {result}=await processPayment(req.scope).run({throwOnError:true,input:{attempt_id:a.id}});res.setHeader('Cache-Control','no-store');res.json(result);}
