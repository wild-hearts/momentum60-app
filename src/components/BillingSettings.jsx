import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../supabaseClient';
import {useAuth} from '../context/AuthContext';

export default function BillingSettings() {
 const {user}=useAuth();
 const [billing,setBilling]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;
  supabase.from('momentum_subscriptions').select('stripe_customer,native_billing_stores,legacy_access,paid_until').eq('user_id',user.id).maybeSingle().then(({data,error})=>{
   if(active){if(error)setError('We could not load your purchase details. Please retry.');else{setBilling(data||{});setError('');}}
  });return()=>{active=false};
 },[user.id,attempt]);
 const stores=billing?.native_billing_stores||[];
 // A Stripe customer is made when checkout opens, so only a paid date means a website purchase.
 const web=Boolean(billing?.paid_until);
 return <section><h2>Your purchase</h2><p>Momentum 60 is a one-off purchase. Nothing renews and there is nothing to cancel.</p>
 {stores.includes('app_store')&&<p>Bought through the Apple App Store.</p>}
 {stores.includes('play_store')&&<p>Bought through Google Play.</p>}
 {web&&<p>Bought on the Momentum 60 website.</p>}
 {billing&&!web&&!stores.length&&<p>{billing.legacy_access?'Your earlier programme access remains available.':'No purchase is recorded yet. If you have already paid, use Restore purchases on the purchase screen before buying again.'}</p>}
 {!billing&&!error&&<p role="status">Loading your purchase details…</p>}
 <p><Link to="/subscribe">Buy or restore a purchase</Link></p>
 {error&&<p role="alert">{error} <button onClick={()=>setAttempt(n=>n+1)}>Retry</button></p>}
 </section>;
}
