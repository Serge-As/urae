import test from 'node:test';
import assert from 'node:assert/strict';
import {PlatformKernel} from '../.build/packages/platform-kernel/src/index.js';
import {InMemoryPlatformRepository} from '../.build/packages/repositories/src/index.js';
import {LedgerService} from '../.build/packages/domain/src/index.js';
import {
  CompletionSuiteService
} from '../.build/packages/completion/src/index.js';

const context=(actorId='owner')=>({
  tenantId:'tenant_a',actorId,activeGroupId:'group_a',groupRoles:actorId==='owner'?['founder','manager']:['member'],
  mandateIds:[],deviceId:'d',sessionId:'s',locale:'fr',timezone:'Africa/Douala',connectivity:'online',requestId:'req_'+actorId
});

async function setup(){
  const repo=new InMemoryPlatformRepository(),kernel=new PlatformKernel();kernel.context.set(context());
  await repo.saveUser({id:'owner',displayName:'Owner',locale:'fr',createdAt:new Date().toISOString()});
  await repo.saveUser({id:'member_2',displayName:'Member Two',locale:'en',createdAt:new Date().toISOString()});
  await repo.saveGroup({id:'group_a',tenantId:'tenant_a',name:'Association A',kind:'association',governanceModel:'community',status:'active',createdBy:'owner',createdAt:new Date().toISOString()});
  await repo.saveMembership({id:'membership_owner',tenantId:'tenant_a',groupId:'group_a',userId:'owner',roles:['founder','manager'],status:'active',joinedAt:new Date().toISOString()});
  await repo.saveMembership({id:'membership_2',tenantId:'tenant_a',groupId:'group_a',userId:'member_2',roles:['member'],status:'active',joinedAt:new Date().toISOString()});
  await repo.saveRubricDefinition({id:'rubric_tontine',tenantId:'tenant_a',groupId:'group_a',name:'Notre tontine',aliases:[],facets:{direction:'MIXED',obligation:'CUSTOM',medium:'CASH',refundability:'CUSTOM',replenishment:'CUSTOM',interestMode:'CUSTOM',eligibilityMode:'RULE_BASED'},status:'ACTIVE',source:'GROUP_CUSTOM',version:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
  return{repo,kernel,completion:new CompletionSuiteService(repo,kernel),ledger:new LedgerService(repo,kernel)};
}

import {tontineEquity,verifyPot,reconcileParticipants} from '../.build/packages/completion/src/tontine-equity.js';
test('Dix appels simples et douze parts, puis doubles ou triple, et plus de séances que de parts',()=>{
 const inputs=[[12,Array(10).fill(1),1000],[12,[1,1,1,1,2,1,1,1,2,1],1200],[12,[1,1,1,1,1,1,1,1,1,3],1200],[4,Array(9).fill(1),900]];
 for(const [parts,calls,expected] of inputs){
  const p=tontineEquity({unit:100,parts,rounds:calls.length,calls,capacity:3});
  assert.equal(p.due,expected);assert.equal(p.principal,expected*parts);
  assert.equal(p.schedule.reduce((v,x)=>v+x.pots,0),parts);
  assert.equal(p.schedule.at(-1).reserve,0);assert.ok(p.schedule.every(x=>x.reserve>=0));
 }
 for(let parts=1;parts<=35;parts++)for(let rounds=1;rounds<=35;rounds++){
  const calls=Array.from({length:rounds},(_,i)=>1+(i%4));
  const p=tontineEquity({unit:173,parts,rounds,calls,capacity:parts});
  assert.equal(p.schedule.reduce((n,x)=>n+x.collected,0),parts*p.due);
 }
});
test('Un total juste ne compense pas deux injustices individuelles',()=>{
 const people=['a','a','b'],paid=people.map(membershipId=>({membershipId,amount:1200}));
 const check=n=>reconcileParticipants(people,1200,[{membershipId:'a',netAmount:2400-n},{membershipId:'b',netAmount:1200+n}],paid);
 assert.equal(check(0).balanced,true);assert.equal(check(1).balanced,false);
 assert.throws(()=>verifyPot({nominalPotAmount:1200},1199,'XAF'),/PRINCIPAL/);
 assert.throws(()=>tontineEquity({unit:100,parts:12,rounds:10,calls:Array(10).fill(1),capacity:1}),/CAPACITY/);
});
test('Gestionnaire, calendrier, preuve de versement et garde de fermeture dans Completion',async()=>{
 const {completion,repo,ledger}=await setup();
 const g='group_a',tenantId='tenant_a',membershipId='membership_owner',rubricId='rubric_tontine';
 const cycle=await completion.create(g,'TONTINE_CYCLE',{title:'G',data:{currency:'XAF',rubricId,rounds:1,potsPerRound:1,equityUnit:100,equityParts:1,equityCalls:[1],nominalPotAmount:100}});
 const share=await completion.addTontineShare(g,{cycleId:cycle.id,membershipId,label:'A'});
 const s=await completion.scheduleTontineShare(g,share.id,1,1);
 await assert.rejects(completion.checkBenefit(g,s,99,'XAF',2),/MISMATCH/);
 await assert.rejects(completion.transition(g,s.id,'SERVED',{expectedVersion:2,patch:{benefitLedgerEntryId:'faux'}}),/PROOF_INVALID/);
 await completion.transition(g,cycle.id,'VALIDATED',{expectedVersion:1});
 await completion.transition(g,cycle.id,'ACTIVE',{expectedVersion:2});
 await assert.rejects(completion.transition(g,cycle.id,'COMPLETED',{expectedVersion:3}),/MEETINGS_REQUIRED/);
 const m={id:'m',title:'Séance',tenantId,groupId:g,status:'open',openedBy:'owner',openedAt:new Date().toISOString()};
 await repo.saveMeeting(m);
 await ledger.recordCashContribution({tenantId,groupId:g,membershipId,meetingId:m.id,rubricId,amount:100,idempotencyKey:'a'});
 const entry=await ledger.recordCashMovement({tenantId,groupId:g,amount:100,direction:'out',counterAccountCode:'MEMBER_FUNDS_LIABILITY',counterAccountType:'liability',descriptionCode:'LEDGER_TONTINE_BENEFIT',sourceType:'tontine_share',sourceId:s.id,idempotencyKey:'b',kind:'tontine_benefit'});
 await completion.markTontineShareServed(g,s.id,entry.id,2);
 await repo.saveMeeting({...m,status:'closed',closedAt:new Date().toISOString()});
 const done=await completion.transition(g,cycle.id,'COMPLETED',{expectedVersion:3,patch:{settlementMeetings:['m']}});
 assert.equal(done.data.completionState,'COMPLETED');
});

test('La route dédiée conserve les appels et détecte une avance non financée',async()=>{
 const {completion}=await setup(),g='group_a';
 const input={name:'Quatre séances',rubricId:'rubric_tontine',rounds:4,potsPerRound:1,equityUnit:100,equityParts:2,equityCalls:[1,1,1,1],nominalPotAmount:400};
 await assert.rejects(completion.createTontineCycle(g,{...input,nominalPotAmount:350}),/PRINCIPAL_MISMATCH/);
 const c=await completion.createTontineCycle(g,input);
 assert.equal(c.data.equityCalls,'[1,1,1,1]');
 const part=await completion.addTontineShare(g,{cycleId:c.id,membershipId:'membership_owner',label:'A'});
 await assert.rejects(completion.scheduleTontineShare(g,part.id,1,1),/UNFUNDED/);
 const next=await completion.scheduleTontineShare(g,part.id,2,1);
 assert.equal(next.data.scheduledRound,2);
 await assert.rejects(completion.checkBenefit(g,next,400,'XAF',2),/PARTS_INCOMPLETE/);
});

test('Choix du groupe, pauses libres, doubles en semaine 5, 6, 7, 9 et triple final',async()=>{
 const {compareCalendars}=await import('../.build/packages/completion/src/tontine-equity.js');
 const opts=compareCalendars(100,12,10);
 for(const first of [5,6,7,9])assert.ok(opts.some(p=>p.calls[first-1]===2&&p.calls[9]===2&&p.result.due===1200));
 assert.ok(opts.some(p=>p.calls[9]===3&&p.result.due===1200));
 assert.ok(opts.some(p=>p.calls.every(x=>x===1)&&p.result.due===1000));
 const pauses=compareCalendars(100,10,12);
 assert.ok(pauses.some(p=>p.calls.filter(x=>x===0).length===2&&p.result.due===1000));
 for(const p of [...opts,...pauses])assert.equal(p.result.schedule.at(-1).reserve,0);
});
