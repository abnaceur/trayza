import type {AuthenticatedMedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {loadPrincipal, forbidden} from '../../../../lib/staff-access';
import {canAccess} from '../../../../modules/hall-access/policy';
import {providerPolicy} from '../../../../lib/payments/provider-policy';
import {accessDb} from '../../../../lib/staff-session';
import {paymentCommandSchema,defaultPaymentSettings} from '../../../../lib/payments/schema';
import {managePaymentConfiguration} from '../../../../workflows/payment-configuration';
export async function GET(req:AuthenticatedMedusaRequest,res:MedusaResponse){
  const venue=req.query.venue_id, vendor=req.query.vendor_id;
  if(typeof venue!=="string" || (vendor !== undefined && typeof vendor !== "string")) throw new MedusaError(MedusaError.Types.INVALID_DATA,"VENUE_REQUIRED");
  const p=await loadPrincipal(req.scope, req.auth_context.actor_type, req.auth_context.actor_id, !!req.auth_context.app_metadata?.hall_mfa);
  const administrator=canAccess(p,"payments.configure",{venueId:venue,vendorId:null});
  if(!administrator && (typeof vendor!=="string" || !canAccess(p,"payments.setup",{venueId:venue,vendorId:vendor}))) throw forbidden();
  const db=accessDb(req.scope), policy=await providerPolicy(db,venue);
  const configs=await db("hall_payment_configuration").where({venue_id:venue}).whereNull("deleted_at")
    .modify(q=>{if(vendor)q.where({vendor_id:vendor});}).orderBy("version","desc").limit(100)
    .select("id","vendor_id","version","provider","mode","active","merchant_id","secret_fingerprint","settings","checks","created_at");
  const latest=await db("hall_payment_configuration").where({venue_id:venue}).max("version as version").first();
  res.setHeader("Cache-Control","no-store");
  res.json({configurations:configs,latest_version:Number(latest?.version||0),policy,can_activate:administrator,defaults:defaultPaymentSettings(),mock_available:process.env.NODE_ENV!=="production"&&(process.env.NODE_ENV==="test"||process.env.HALL_ENABLE_MOCK==="true")});
}
export async function POST(req:AuthenticatedMedusaRequest,res:MedusaResponse){const parsed=paymentCommandSchema.safeParse(req.body);if(!parsed.success)throw new MedusaError(MedusaError.Types.INVALID_DATA,'INVALID_PAYMENT_CONFIGURATION');const {result}=await managePaymentConfiguration(req.scope).run({throwOnError:true,input:{actorType:req.auth_context.actor_type,actorId:req.auth_context.actor_id,identityId:req.auth_context.auth_identity_id,mfaVerified:!!req.auth_context.app_metadata?.hall_mfa,data:parsed.data}});res.json(result);}
