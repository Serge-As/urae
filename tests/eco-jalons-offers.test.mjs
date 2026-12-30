import test from 'node:test';
import assert from 'node:assert/strict';
import {InMemoryPlatformRepository,D1PlatformRepository} from '../.build/packages/repositories/src/index.js';
import {PlatformKernel} from '../.build/packages/platform-kernel/src/index.js';
import {MarketService} from '../.build/packages/market/src/index.js';
import {SQLiteD1} from '../scripts/sqlite-d1.mjs';
async function setup(sql=false){const db=sql?new SQLiteD1(':memory:'):null;if(db)db.migrate();const repo=db?new D1PlatformRepository(db):new InMemoryPlatformRepository(),kernel=new PlatformKernel();const set=(actorId='owner',tenantId='t')=>kernel.context.set({tenantId,actorId,activeGroupId:'g',groupRoles:actorId==='owner'?['founder']:['member'],mandateIds:[],deviceId:'d',sessionId:'s',locale:'fr',timezone:'Africa/Douala',connectivity:'online',requestId:'r'});set();await repo.saveGroup({id:'g',tenantId:'t',name:'Synthetic boutique',kind:'association',governanceModel:'community',status:'active',createdBy:'owner',createdAt:new Date().toISOString()});await repo.saveMembership({id:'m',tenantId:'t',groupId:'g',userId:'member',roles:['member'],status:'active',joinedAt:new Date().toISOString()});const market=new MarketService(repo,kernel),stock=await market.createStock('g',{sku:'SOAP',name:'Soap',quantity:20,unitPrice:1000,published:true});return{db,repo,market,stock,set};}
import {ecoOffer} from '../.build/packages/market/src/eco-offer.js';
test('Cinq points et non cinq pour cent du montant vendu',()=>{
  for(const [seller,client,net] of [[20,8500,8000],[15,9000,8500],[10,9500,9000],[25,8000,7500]]){
    const p=ecoOffer(10000,seller);
    assert.deepEqual([p.clientDiscount,p.unitPrice,p.sellerNet,p.ecoFee],[seller-5,client,net,500]);
  }
  for(let n=100;n<2000;n++){const p=ecoOffer(n,20);assert.equal(p.unitPrice,p.sellerNet+p.ecoFee);}
  for(const v of [0,5,6.5,100,NaN])assert.throws(()=>ecoOffer(500,v));
});
for(const sql of [false,true])test('Boutique, prix figé, livraison et retour, base SQLite '+sql,async()=>{
  const {market}=await setup(sql);
  const item=await market.createStock('g',{sku:'RICE',name:'Riz',quantity:4,unitPrice:10000,sellerDiscount:20,published:true});
  assert.equal((await market.storefront('g')).items.find(x=>x.id===item.id).unitPrice,8500);
  const input={stockItemId:item.id,quantity:4,customerRef:'client'};
  await assert.rejects(market.createOrder('g',{...input,unitPrice:1500}),/ECO_OFFER_PRICE_CHANGED/);
  const o=await market.createOrder('g',input);
  assert.equal(o.data.ecoDue,0);
  await market.deliver('g',o.id,3,{idempotencyKey:'deliver_rice_01'});
  await market.returnItems('g',o.id,1,'Retour',{idempotencyKey:'return_rice_01',disposition:'QUARANTINE'});
  const h=await market.orderHistory('g',o.id);
  assert.equal(h.order.data.ecoDue,1000);assert.equal(h.order.data.sellerDue,16000);
});
