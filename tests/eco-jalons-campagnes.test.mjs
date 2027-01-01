import test from 'node:test';
import assert from 'node:assert/strict';
import {InMemoryPlatformRepository,D1PlatformRepository} from '../.build/packages/repositories/src/index.js';
import {PlatformKernel} from '../.build/packages/platform-kernel/src/index.js';
import {MarketService} from '../.build/packages/market/src/index.js';
import {SQLiteD1} from '../scripts/sqlite-d1.mjs';
async function setup(sql=false){const db=sql?new SQLiteD1(':memory:'):null;if(db)db.migrate();const repo=db?new D1PlatformRepository(db):new InMemoryPlatformRepository(),kernel=new PlatformKernel();const set=(actorId='owner',tenantId='t')=>kernel.context.set({tenantId,actorId,activeGroupId:'g',groupRoles:actorId==='owner'?['founder']:['member'],mandateIds:[],deviceId:'d',sessionId:'s',locale:'fr',timezone:'Africa/Douala',connectivity:'online',requestId:'r'});set();await repo.saveGroup({id:'g',tenantId:'t',name:'Synthetic boutique',kind:'association',governanceModel:'community',status:'active',createdBy:'owner',createdAt:new Date().toISOString()});await repo.saveMembership({id:'m',tenantId:'t',groupId:'g',userId:'member',roles:['member'],status:'active',joinedAt:new Date().toISOString()});const market=new MarketService(repo,kernel),stock=await market.createStock('g',{sku:'SOAP',name:'Soap',quantity:20,unitPrice:1000,published:true});return{db,repo,market,stock,set};}

import {priceSites,regionalCapitals} from '../.build/packages/market/src/site-promotion.js';
const plan={code:'RIZ-01',label:'Sac de riz',unit:'sac',reference:10000,discount:20,unitCost:7400,minimumMargin:600,budget:200000,national:true,from:'',until:'',
 sites:regionalCapitals.map(city=>({city,point:'Dépôt 1',quantity:10}))};
test('Une publication nationale inclut tous les chefs-lieux et protège le budget du vendeur',()=>{
 const p=priceSites(plan);
 assert.equal(p.sites.length,10);assert.equal(p.volume,100);assert.equal(p.eco,50000);assert.equal(p.seller,800000);
 assert.equal(p.saving,150000);assert.equal(p.margin,600);
 assert.throws(()=>priceSites({...plan,sites:plan.sites.slice(0,9)}),/COVERAGE/);
 assert.throws(()=>priceSites({...plan,sites:[...plan.sites,{...plan.sites.at(-1),city:' YAOUNDE '}]}),/DUPLICATE/);
 assert.throws(()=>priceSites({...plan,minimumMargin:601}),/MARGIN/);
 assert.throws(()=>priceSites({...plan,budget:199999}),/BUDGET/);
 assert.throws(()=>priceSites({...plan,from:'2027-05-01T10:00+01:00',until:'2027-04-01T10:00+01:00'}),/PERIOD/);
});
for(const sql of [false,true])test('Vente en ligne, ajout de site, bon, livraison partielle, retour, annulation et synthèse · '+(sql?'SQLite':'mémoire'),async()=>{
 const {db,repo,market,set}=await setup(sql);
 try{
  set('member');await assert.rejects(market.publishPromotion('g',plan),/FORBIDDEN/);
  await assert.rejects(market.sitePromotions('g'),/FORBIDDEN/);
  set();
  const [a,b]=await Promise.all([market.publishPromotion('g',plan),market.publishPromotion('g',plan)]);
  assert.notEqual(a.replay,b.replay);
  assert.deepEqual(a.lots,b.lots);
  const plus={...plan,national:false,sites:[{city:'Kribi',point:'Port',quantity:5}]};
  await assert.rejects(market.publishPromotion('g',{...plus,sites:[...plus.sites,plan.sites[0]]}),/DUPLICATE/);
  await assert.rejects(market.publishPromotion('g',{...plus,label:'Autre produit'}),/TERMS/);
  const added=await market.publishPromotion('g',plus);assert.equal(added.lots.length,1);
  const id=added.lots[0];
  const view=async()=> (await market.sitePromotions('g')).find(x=>x.code===plan.code);
  const start=await view();
  assert.equal(start.sites.length,11);assert.equal(start.capitals,10);assert.equal(start.totals.available,105);
  const row=await repo.getWorkspaceRecord('t',id);
  assert.equal(row.data.unitCost,undefined);assert.equal(row.data.minimumMargin,undefined);
  assert.equal((await market.stockMovements('g',id)).length,1);
  const input={stockItemId:id,quantity:4,idempotencyKey:'essai_client_1',unitPrice:8500};
  set('member');
  const offer=(await market.storefront('g')).items.find(x=>x.id===id);
  assert.equal(offer.promotionCity,'Kribi');assert.equal(offer.unitPrice,8500);
  const receipt=await market.reservePromotion('g',input);
  assert.equal((await market.reservePromotion('g',input)).id,receipt.id);assert.ok(receipt.data.voucherRef);
  assert.equal(receipt.data.sellerNet,undefined);
  await assert.rejects(market.reservePromotion('g',{...input,idempotencyKey:'other_order_2'}),/INSUFFICIENT/);
  set();
  assert.equal((await view()).totals.eco,0);
  await assert.rejects(market.deliver('g',receipt.id,3,{}),/PROMOTION_PROOF/);
  const deliver=()=>market.deliver('g',receipt.id,3,{evidenceRef:'BL-01',idempotencyKey:'preuve_remise_1'});
  await deliver();await deliver();
  await market.returnItems('g',receipt.id,1,'Contrôle',{disposition:'QUARANTINE',idempotencyKey:'retour_site_1'});
  await market.cancelOrderRemainder('g',receipt.id,1,'Solde annulé',{idempotencyKey:'annulation_1'});
  const end=await view(),x=end.totals;
  assert.equal(x.issued,1);assert.equal(x.open,0);assert.equal(x.fulfilled,1);
  assert.equal(x.returned,1);assert.equal(x.net,2);assert.equal(x.quarantine,1);
  assert.equal(x.available,102);assert.equal(x.seller,16000);assert.equal(x.customer,17000);assert.equal(x.eco,1000);
  assert.equal(x.saving,3000);assert.equal(x.customer,x.seller+x.eco);
  await assert.rejects(market.deliver('g',receipt.id,1,{evidenceRef:'BL-02'}),/EXCEEDS/);
  assert.equal((await market.publishPromotion('g',plus)).replay,true);
  assert.deepEqual((await view()).totals,x);
  const later={...plus,code:'LATER',from:'2090-04-01T12:00+01:00',until:'2090-04-03T12:00+01:00'};
  const future=await market.publishPromotion('g',later);
  await assert.rejects(market.reservePromotion('g',{...input,idempotencyKey:'other_order_3',stockItemId:future.lots[0]}),/STOCK_NOT_AVAILABLE/);
 }finally{db?.close()}
});
