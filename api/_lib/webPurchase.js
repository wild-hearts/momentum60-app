// What Stripe says about this customer's Momentum 60 payments. A fully refunded
// charge, or one under a dispute that has not been won, no longer counts.
import {APP_TAG} from './access.js';
export async function chargeRevoked(stripe,charge){
 if(charge?.refunded)return true;
 if(charge?.disputed){const disputes=await stripe.disputes.list({charge:charge.id,limit:100});if(disputes.data.some(d=>!['won','warning_closed'].includes(d.status)))return true;}
 return false;
}
export async function webPurchase(stripe,customer){
 let owned=null,pending=false,revoked=false;
 for await(const intent of stripe.paymentIntents.list({customer,limit:100,expand:['data.latest_charge']})){
  if(intent.metadata?.brand!==APP_TAG)continue;
  if(intent.status==='processing'){pending=true;continue;}
  if(intent.status!=='succeeded')continue;
  const charge=typeof intent.latest_charge==='string'?await stripe.charges.retrieve(intent.latest_charge):intent.latest_charge;
  if(await chargeRevoked(stripe,charge))revoked=true;else owned??=intent.id;
 }
 return {owned,pending,revoked};
}
