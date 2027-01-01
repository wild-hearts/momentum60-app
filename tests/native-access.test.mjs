import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,createSign} from 'node:crypto';
import {applePurchase,googlePurchase,nativeAccess,nativeBillingStores,mayClaim,savePurchase,reconcileNative,PurchaseOwnedElsewhere,shouldApply,isSandboxAllowed} from '../api/_lib/nativeAccess.js';
import {verifyAppleTransaction,verifyAppleNotification} from '../api/_lib/appleStore.js';
import {NEVER_EXPIRES} from '../api/_lib/access.js';
import {APPLE_ROOT_G3} from '../api/_lib/appleRoot.js';

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const future=Date.now()+86400000,past=Date.now()-86400000;
const tx={originalTransactionId:'1000001',productId:'full',type:'Non-Consumable',appAccountToken:A,environment:'Production'};
const play={purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',obfuscatedExternalAccountId:A,productLineItem:[{productId:'full',productOfferDetails:{refundableQuantity:1}}]};

test('only approved store products become purchases',()=>{
 assert.equal(applePurchase(tx,['full']).purchase_id,'1000001');
 assert.equal(applePurchase(tx,[]),null);assert.equal(applePurchase(null,['full']),null);
 assert.equal(applePurchase({...tx,type:'Auto-Renewable Subscription'},['full']),null);
 assert.equal(applePurchase({...tx,type:'Consumable'},['full']),null);
 assert.equal(googlePurchase('token',play,['full']).product,'full');
 assert.equal(googlePurchase('token',play,['other']),null);assert.equal(googlePurchase('token',null,['full']),null);
});
test('Apple sandbox and Google test purchases unlock the review build',()=>{
 assert.ok(nativeAccess([applePurchase({...tx,environment:'Sandbox'},['full'])]));
 assert.ok(nativeAccess([googlePurchase('token',{...play,testPurchaseContext:{fopType:'TEST'}},['full'])]));
});
test('a purchase never expires; refunds, revocations and unpaid states cannot unlock',()=>{
 assert.equal(nativeAccess([applePurchase(tx,['full'])],Date.now()+50*365*86400000),NEVER_EXPIRES);
 assert.equal(nativeAccess([applePurchase({...tx,revocationDate:past},['full'])]),null);
 assert.equal(nativeAccess([googlePurchase('token',{...play,purchaseStateContext:{purchaseState:'CANCELLED'}},['full'])]),null);
 assert.equal(nativeAccess([googlePurchase('token',{...play,productLineItem:[{productId:'full',productOfferDetails:{refundableQuantity:0}}]},['full'])]),null);
 for(const state of ['PENDING','PURCHASE_STATE_UNSPECIFIED',undefined])
  assert.equal(googlePurchase('token',{...play,purchaseStateContext:{purchaseState:state}},['full']),null,String(state));
 assert.equal(nativeAccess([]),null);assert.equal(nativeAccess(null),null);
});
test('billing owners come from purchase records, and only entitled ones give access',()=>{
 const rows=[{store:'app_store',entitled:true,expires_at:NEVER_EXPIRES},{store:'play_store',entitled:true,expires_at:NEVER_EXPIRES},{store:'play_store',entitled:false,expires_at:NEVER_EXPIRES}];
 assert.equal(nativeAccess(rows),NEVER_EXPIRES);
 assert.deepEqual(nativeBillingStores(rows),['app_store','play_store']);
 assert.deepEqual(nativeBillingStores([{store:'app_store',entitled:false}]),[]);
});
test('a purchase bought for or claimed by one account cannot unlock another',()=>{
 const purchase=applePurchase(tx,['full']);
 assert.equal(mayClaim(purchase,undefined,A),true);assert.equal(mayClaim(purchase,A,A),true);
 assert.equal(mayClaim(purchase,undefined,B),false);
 assert.equal(mayClaim({...purchase,account:null},A,B),false);
 assert.equal(mayClaim({...purchase,account:null},undefined,B),true);
 assert.equal(applePurchase({...tx,appAccountToken:'not-a-uuid'},['full']).account,null);
});

test('data without Apple’s signature is rejected before it is read',async()=>{
 assert.equal(createHash('sha256').update(APPLE_ROOT_G3).digest('hex'),'63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179');
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const payload=encode({...tx,bundleId:'com.themomentumrule.momentum60',signedDate:Date.now()});
 const unsigned=`${encode({alg:'none'})}.${payload}.`;
 // Signed with a key the attacker controls while presenting Apple's real root in the chain.
 const {privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'}),root=APPLE_ROOT_G3.toString('base64');
 const head=encode({alg:'ES256',x5c:[root,root,root]});
 const forged=`${head}.${payload}.${createSign('SHA256').update(`${head}.${payload}`).sign({key:privateKey,dsaEncoding:'ieee-p1363'},'base64url')}`;
 for(const value of [unsigned,forged,'not.a.jws','',null,'x'.repeat(30000)]){
  await assert.rejects(verifyAppleTransaction(value),/rejected|Invalid/);
  await assert.rejects(verifyAppleNotification(value),/rejected|Invalid/);
 }
});

// The smallest stand-in for the database client that keeps the real uniqueness rules.
function fakeDb(){
 const tables={momentum_native_purchases:[],momentum_subscriptions:[]},keys={momentum_native_purchases:['store','purchase_id'],momentum_subscriptions:['user_id']};
 const deleted=new Set();
 return {tables,deleted,auth:{admin:{getUserById:async id=>deleted.has(id)?{data:{user:null},error:{status:404}}:{data:{user:{id}},error:null}}},from(name){const rows=tables[name],filters=[];let op='select',payload;
  const match=row=>filters.every(([k,v])=>row[k]===v),same=(a,b)=>keys[name].every(k=>a[k]===b[k]);
  const run=async()=>{
   if(op==='insert'||op==='upsert'){if(rows.some(row=>same(row,payload)))return op==='upsert'?{data:[],error:null}:{data:null,error:{code:'23505'}};
    rows.push(name==='momentum_subscriptions'?{native_reconciliation_version:0,native_paid_until:null,native_billing_stores:[],...payload}:{...payload});return {data:[payload],error:null};}
   const hit=rows.filter(match);if(op==='update')hit.forEach(row=>Object.assign(row,payload));return {data:hit.map(row=>({...row})),error:null};
  };
  const q={select:()=>q,eq:(k,v)=>(filters.push([k,v]),q),insert:row=>(op='insert',payload=row,q),update:row=>(op='update',payload=row,q),upsert:row=>(op='upsert',payload=row,q),
   maybeSingle:()=>run().then(r=>({...r,data:r.data?.[0]??null})),single:()=>run().then(r=>({...r,data:r.data?.[0]??null})),then:(ok,no)=>run().then(ok,no)};
  return q;}};
}
test('verified purchases grant access to one account, and a refund removes it',async()=>{
 const db=fakeDb(),purchase={...applePurchase(tx,['full']),account:null};
 await savePurchase(db,A,purchase);assert.equal(await reconcileNative(db,A),true);
 const owner=()=>db.tables.momentum_subscriptions.find(row=>row.user_id===A);
 assert.equal(owner().native_paid_until,purchase.expires_at);assert.deepEqual(owner().native_billing_stores,['app_store']);
 // The same store subscription presented by a second account is refused and grants nothing.
 await assert.rejects(savePurchase(db,B,purchase),PurchaseOwnedElsewhere);assert.equal(await reconcileNative(db,B),false);
 assert.equal(db.tables.momentum_native_purchases.length,1);assert.equal(db.tables.momentum_native_purchases[0].user_id,A);
 // A purchase made for account A is refused for account B even when B presents it first.
 await assert.rejects(savePurchase(db,B,{...purchase,purchase_id:'1000002',account:A}),PurchaseOwnedElsewhere);
 // A later refund from the store ends access at once.
 await savePurchase(db,A,{...purchase,entitled:false});assert.equal(await reconcileNative(db,A),false);
 assert.equal(owner().native_paid_until,null);assert.deepEqual(owner().native_billing_stores,[]);assert.equal(owner().native_reconciliation_version,2);
});

test('a stale Apple record cannot undo a refund, and a retried one is harmless',async()=>{
 assert.equal(shouldApply(null,1),true);assert.equal(shouldApply(5,5),true);assert.equal(shouldApply(5,4),false);assert.equal(shouldApply(5,null),false);
 const db=fakeDb(),bought={...applePurchase({...tx,signedDate:1000},['full']),account:null};
 await savePurchase(db,A,bought);assert.equal(await reconcileNative(db,A),true);
 // Apple's REFUND notice, signed later.
 await savePurchase(db,A,applePurchase({...tx,revocationDate:past},['full'],{signedMs:3000}));assert.equal(await reconcileNative(db,A),false);
 // The app replays the receipt it saved before the refund: ignored.
 await savePurchase(db,A,bought);assert.equal(await reconcileNative(db,A),false);
 assert.equal(db.tables.momentum_native_purchases[0].last_signed_ms,3000);
});
test('a one-off purchase can be restored once its buying account is deleted, and only once',async()=>{
 const db=fakeDb(),purchase=applePurchase(tx,['full']);
 await assert.rejects(savePurchase(db,B,purchase),PurchaseOwnedElsewhere);
 db.deleted.add(A);await savePurchase(db,B,purchase);assert.equal(await reconcileNative(db,B),true);
 await assert.rejects(savePurchase(db,'33333333-3333-4333-8333-333333333333',purchase),PurchaseOwnedElsewhere);
});
test('a refunded Google purchase cannot be revived by the app sending it again',async()=>{
 const db=fakeDb(),bought=googlePurchase('token',play,['full']);
 await savePurchase(db,A,bought);await savePurchase(db,A,{...bought,entitled:false});await savePurchase(db,A,bought);
 assert.equal(await reconcileNative(db,A),false);
});
test('test purchases count for everyone until the switch is off, then only for named testers',async()=>{
 assert.equal(isSandboxAllowed(null,'',undefined),true);
 assert.equal(isSandboxAllowed('Me@Example.com',' me@example.com ,x@y.z','false'),true);
 assert.equal(isSandboxAllowed('other@example.com','me@example.com','false'),false);
 assert.equal(isSandboxAllowed(null,'me@example.com','false'),false);
 const rows=[{store:'app_store',entitled:true,environment:'Sandbox',expires_at:new Date(future).toISOString()}];
 assert.ok(nativeAccess(rows,Date.now(),true));assert.equal(nativeAccess(rows,Date.now(),false),null);assert.deepEqual(nativeBillingStores(rows,false),[]);
 const previous=process.env.ALLOW_SANDBOX_ACCESS;process.env.ALLOW_SANDBOX_ACCESS='false';
 try{
  const db=fakeDb();db.auth={admin:{getUserById:async()=>({data:{user:{email:'stranger@example.com'}},error:null})}};
  await savePurchase(db,A,{...applePurchase({...tx,environment:'Sandbox'},['full']),account:null});
  assert.equal(await reconcileNative(db,A),false);
 }finally{if(previous===undefined)delete process.env.ALLOW_SANDBOX_ACCESS;else process.env.ALLOW_SANDBOX_ACCESS=previous}
});
