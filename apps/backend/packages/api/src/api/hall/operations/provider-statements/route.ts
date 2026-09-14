import type {AuthenticatedMedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {statementSchema,recordProviderStatement} from '../../../../workflows/provider-statement';
export async function POST(req:AuthenticatedMedusaRequest,res:MedusaResponse){const d=statementSchema.safeParse(req.body);if(!d.success)throw new MedusaError(MedusaError.Types.INVALID_DATA,'INVALID_PROVIDER_STATEMENT');const {result}=await recordProviderStatement(req.scope).run({throwOnError:true,input:{actorType:req.auth_context.actor_type,actorId:req.auth_context.actor_id,mfaVerified:!!req.auth_context.app_metadata?.hall_mfa,data:d.data}});res.json(result);}
