import type {AuthenticatedMedusaRequest,MedusaResponse} from '@medusajs/framework/http';
import {MedusaError} from '@medusajs/framework/utils';
import {requirePermission} from '../../../../lib/staff-access';
import {operationalAnalytics} from '../../../../lib/operational-analytics';
import {dubaiDay} from '../../../../lib/settlement-report';
export async function GET(req:AuthenticatedMedusaRequest,res:MedusaResponse<Awaited<ReturnType<typeof operationalAnalytics>>>){const {venue_id,date,vendor_id}=req.query;if(typeof venue_id!=='string'||typeof date!=='string'||vendor_id!==undefined&&typeof vendor_id!=='string')throw new MedusaError(MedusaError.Types.INVALID_DATA,'REPORT_SCOPE_REQUIRED');try{dubaiDay(date);}catch{throw new MedusaError(MedusaError.Types.INVALID_DATA,'INVALID_REPORT_DATE');}await requirePermission(req,'settlement.read',{venueId:venue_id,vendorId:typeof vendor_id==='string'?vendor_id:null});res.setHeader('Cache-Control','no-store');res.json(await operationalAnalytics(req.scope,venue_id,date,vendor_id as string|undefined));}
