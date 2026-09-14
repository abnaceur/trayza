import type {MedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {receivePaymentWebhook} from '../../../../../workflows/payment-webhook';
export async function POST(req:MedusaRequest,res:MedusaResponse){const raw=(req as any).rawBody;if(!raw)throw new MedusaError(MedusaError.Types.INVALID_DATA,'RAW_WEBHOOK_REQUIRED');const {result}=await receivePaymentWebhook(req.scope).run({throwOnError:true,input:{configuration_id:req.params.configuration_id,raw:Buffer.isBuffer(raw)?raw.toString("utf8"):String(raw),headers:req.headers}});res.json(result);}
