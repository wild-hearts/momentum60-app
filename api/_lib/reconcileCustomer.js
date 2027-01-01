import {NEVER_EXPIRES} from './access.js';
import {webPurchase} from './webPurchase.js';
export async function reconcileCustomer(db,stripe,customer,attempt=0){
 const {data:owner,error}=await db.from('momentum_subscriptions').select('user_id,last_paid_until,reconciliation_version').eq('stripe_customer',customer).maybeSingle();if(error)throw error;if(!owner)return;
 const {owned,revoked}=await webPurchase(stripe,customer);
 const paidUntil=owned?NEVER_EXPIRES:null;
 const result=await db.from('momentum_subscriptions').update({stripe_subscription:null,status:owned?'active':revoked?'revoked':'inactive',paid_until:paidUntil,last_paid_until:paidUntil||owner.last_paid_until,reconciliation_version:owner.reconciliation_version+1,updated_at:new Date().toISOString()}).eq('user_id',owner.user_id).eq('reconciliation_version',owner.reconciliation_version).select('user_id');if(result.error)throw result.error;if(!result.data?.length){if(attempt>=3)throw Error('Concurrent billing change; retry reconciliation');return reconcileCustomer(db,stripe,customer,attempt+1);}
}
