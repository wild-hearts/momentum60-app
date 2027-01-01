import {databaseService,stripeService,identity,allowClient} from './_lib/billing.js';
import {APP_TAG} from './_lib/access.js';
export default async function handler(req,res){
 if(allowClient(req,res))return;
 if(req.method!=='POST')return res.status(405).end();
 try{
  const db=databaseService();const user=await identity(req,db);
  const lock=await db.rpc('begin_momentum_billing',{owner_id:user.id,deleting_account:true});if(lock.error)throw lock.error;
  const {data:billing,error}=await db.from('momentum_subscriptions').select('stripe_customer').eq('user_id',user.id).maybeSingle();if(error)throw error;
  // Close any checkout still open before removing the account-to-customer mapping. Nothing renews, so there is nothing to cancel.
  if(billing?.stripe_customer){const stripe=stripeService();for await(const session of stripe.checkout.sessions.list({customer:billing.stripe_customer,status:'open',limit:100})){if(session.metadata?.brand===APP_TAG)await stripe.checkout.sessions.expire(session.id);}}
  const result=await db.rpc('delete_momentum_account',{owner_id:user.id});if(result.error)throw result.error;
  return res.json({deleted:true});
 }catch{return res.status(503).json({error:'Account deletion could not be confirmed. Please retry.'});}
}
