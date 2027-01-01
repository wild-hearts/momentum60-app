import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webPurchase} from '../api/_lib/webPurchase.js';
import {reconcileCustomer} from '../api/_lib/reconcileCustomer.js';
import {NEVER_EXPIRES} from '../api/_lib/access.js';

const intent=(id,extra={})=>({id,status:'succeeded',metadata:{brand:'momentum60'},latest_charge:{id:`ch_${id}`},...extra});
const stripe=(intents,dispute='needs_response')=>({paymentIntents:{list:async function*(){yield* intents}},disputes:{list:async()=>({data:[{status:dispute}]})}});

test('one succeeded payment owns it; other brands on the same Stripe account do not count',async()=>{
 assert.equal((await webPurchase(stripe([intent('pi_1')]),'cus')).owned,'pi_1');
 assert.equal((await webPurchase(stripe([intent('pi_2',{metadata:{brand:'tadavite'}}),intent('pi_3',{metadata:{}}),intent('pi_4',{status:'requires_payment_method'})]),'cus')).owned,null);
 assert.equal((await webPurchase(stripe([intent('pi_5',{status:'processing'})]),'cus')).pending,true);
});
test('a full refund or an unresolved dispute takes access away; a won dispute does not',async()=>{
 const refunded=await webPurchase(stripe([intent('pi_1',{latest_charge:{id:'ch',refunded:true}})]),'cus');assert.deepEqual([refunded.owned,refunded.revoked],[null,true]);
 const disputed=intent('pi_2',{latest_charge:{id:'ch',disputed:true}});
 assert.equal((await webPurchase(stripe([disputed]),'cus')).owned,null);
 assert.equal((await webPurchase(stripe([disputed],'won'),'cus')).owned,'pi_2');
 // Buying again after a refund works.
 assert.equal((await webPurchase(stripe([intent('pi_3',{latest_charge:{id:'ch',refunded:true}}),intent('pi_4')]),'cus')).owned,'pi_4');
});

// `conflict` makes the first write lose to a newer one, as two webhooks can.
function fakeDb(conflict){
 const state={row:{user_id:'u',last_paid_until:null,reconciliation_version:0}};let conflicted=!conflict;
 state.db={from(){let patch,expected;const query={select(){if(patch){if(!conflicted){conflicted=true;state.row={...state.row,reconciliation_version:1};}if(expected!==state.row.reconciliation_version)return Promise.resolve({data:[]});state.row={...state.row,...patch};return Promise.resolve({data:[{user_id:'u'}]});}return query},eq(k,v){if(k==='reconciliation_version')expected=v;return query},maybeSingle:async()=>({data:{...state.row}}),update(value){patch=value;return query}};return query}};
 return state;
}
test('a purchase is recorded as access that never expires, and a refund clears it',async()=>{
 const state=fakeDb();await reconcileCustomer(state.db,stripe([intent('pi_1')]),'cus');
 assert.equal(state.row.status,'active');assert.equal(state.row.paid_until,NEVER_EXPIRES);assert.ok(Date.parse(state.row.paid_until)>Date.now()+100*365*86400000);
 await reconcileCustomer(state.db,stripe([intent('pi_1',{latest_charge:{id:'ch',refunded:true}})]),'cus');
 assert.equal(state.row.status,'revoked');assert.equal(state.row.paid_until,null);
});
test('a stale answer cannot overwrite a newer reconciliation',async()=>{
 const state=fakeDb(true);let lists=0;
 const client={paymentIntents:{list:async function*(){lists++;yield intent('pi_1',{latest_charge:{id:'ch',refunded:lists>1}})}}};
 await reconcileCustomer(state.db,client,'cus');
 assert.equal(lists,2);assert.equal(state.row.paid_until,null);assert.equal(state.row.reconciliation_version,2);
});
