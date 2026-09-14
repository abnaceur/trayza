import type {AuthenticatedMedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {requirePermission} from '../../../../lib/staff-access';
import {accessDb} from '../../../../lib/staff-session';
import {requestRefund,refundSchema} from '../../../../workflows/request-refund';
import {processRefund} from '../../../../workflows/process-refund';
export async function GET(req:AuthenticatedMedusaRequest,res:MedusaResponse){const venue=req.query.venue_id;if(typeof venue!=='string')throw new MedusaError(MedusaError.Types.INVALID_DATA,'VENUE_REQUIRED');await requirePermission(req,'refund.process',{venueId:venue,vendorId:null});res.setHeader('Cache-Control','no-store');res.json({refunds:await accessDb(req.scope)('hall_refund').where({venue_id:venue}).orderBy('created_at','desc').limit(100).select('id','master_id','amount_fils','allocations','status','reason','created_at','external_id')});}
export async function POST(req:AuthenticatedMedusaRequest,res:MedusaResponse){const parsed=refundSchema.safeParse(req.body);if(!parsed.success)throw new MedusaError(MedusaError.Types.INVALID_DATA,'INVALID_REFUND');const {result:refund}=await requestRefund(req.scope).run({throwOnError:true,input:{actorType:req.auth_context.actor_type,actorId:req.auth_context.actor_id,mfaVerified:!!req.auth_context.app_metadata?.hall_mfa,data:parsed.data}});const {result}=await processRefund(req.scope).run({throwOnError:true,input:{refund_id:refund.id}});res.json(result);}
