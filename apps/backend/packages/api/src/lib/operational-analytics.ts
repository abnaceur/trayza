import type {MedusaContainer} from '@medusajs/framework/types';
import {accessDb} from './staff-session';
import {dubaiDay} from './settlement-report';
export async function operationalAnalytics(container:MedusaContainer,venue:string,date:string,vendor?:string){
 const db=accessDb(container),{start,end}=dubaiDay(date);
 return db.transaction(async trx=>{await trx.raw('set transaction isolation level repeatable read, read only');
 const scope=()=>trx('hall_vendor_order as v').join('hall_master_order as m','m.id','v.master_id').where('v.venue_id',venue).where('m.created_at','>=',start).where('m.created_at','<',end).modify(q=>{if(vendor)q.where('v.vendor_id',vendor);});
 const aggregate=await scope().select(trx.raw(`count(*)::int as vendor_orders,count(distinct m.id)::int as master_orders,coalesce(sum(v.total_fils) filter(where m.payment_status='paid'),0)::bigint as gross_fils,count(*) filter(where v.accepted_at is not null)::int as accepted,count(*) filter(where v.status='REJECTED')::int as rejected,count(*) filter(where v.status='CANCELLED')::int as cancelled,avg(extract(epoch from (v.ready_at-coalesce(v.preparing_at,v.accepted_at)))) as average_preparation_seconds,count(*) filter(where v.ready_at > m.created_at+v.prep_minutes*interval '1 minute')::int as late_orders,count(*) filter(where v.ready_at is not null)::int as prepared_orders`)).first();
 const hourly=await scope().select(trx.raw(`extract(hour from m.created_at at time zone 'Asia/Dubai')::int as hour`)).countDistinct('m.id as orders').groupByRaw(`extract(hour from m.created_at at time zone 'Asia/Dubai')`).orderBy('hour');
 const products=await scope().joinRaw('cross join lateral jsonb_array_elements(v.lines) as line').select(trx.raw(`line->>'item_id' as id,line->>'name' as name,line->>'name_ar' as name_ar,sum((line->>'quantity')::int)::int as quantity,sum((line->>'total_fils')::bigint)::bigint as gross_fils`)).groupByRaw("line->>'item_id',line->>'name',line->>'name_ar'").orderBy('quantity','desc').limit(20);
 const soldouts=await trx('hall_operation_audit').where({venue_id:venue}).where('created_at','>=',start).where('created_at','<',end).whereRaw("detail->>'became_unavailable'='true'").modify(q=>{if(vendor)q.whereRaw("detail->>'vendor_id'=?",[vendor]);}).count('* as count').first();
 return {date,vendor_id:vendor||null,...aggregate,gross_fils:Number(aggregate?.gross_fils||0),sold_out_events:Number(soldouts?.count||0),hourly,products};
 });
}
