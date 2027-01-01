import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionAdvice,collectionDay,collectionMonthEnd,validateCollectionWindow} from '../.build/packages/rubrics/src/collection-window.js';
import {planLine,allocateEnvelope} from '../.build/apps/web/src/member-envelope.js';
import {InMemoryPlatformRepository,D1PlatformRepository} from '../.build/packages/repositories/src/index.js';
import {SQLiteD1} from '../scripts/sqlite-d1.mjs';
import {PlatformKernel} from '../.build/packages/platform-kernel/src/index.js';
import {RubricKnowledgeService} from '../.build/packages/rubrics/src/index.js';

const rule={id:'first',revision:1,start:'2027-01-01',end:'',reference:'AG N°5',minimum:1000,frequency:'MONTH',total:12000,deadline:'',byMeeting:0,priority:1,carry:false,stop:false};
const entries=Array.from({length:12},(_,i)=>({day:'2027-'+String(i+1).padStart(2,'0')+'-10',id:'s'+(i+1),paid:500}));
const due=(w,n,rows=entries,exceptions=[])=>collectionAdvice([validateCollectionWindow(w)],rows,'m','s'+n,exceptions);
test('Les soldes à trois, six ou neuf mois dépendent uniquement du groupe',()=>{
 for(const n of [3,6,9]){
   assert.equal(collectionMonthEnd('2027-01-10',n),['2027-03-31','2027-06-30','2027-09-30'][n/3-1]);
   const w={...rule,deadline:entries[n-1].day};
   assert.equal(due(w,n-1).amount,500);
   assert.equal(due(w,n).amount,12000-n*500);
   assert.equal(due({...w,minimum:0},n-1).amount,0);
   assert.equal(due(rule,n).amount,500);
   assert.equal(due({...rule,byMeeting:n},n).amount,12000-n*500);
 }
 assert.equal(collectionMonthEnd('2027-12-31',3),'2028-02-29');
 assert.throws(()=>collectionMonthEnd('2027-12-31',0));
 assert.throws(()=>validateCollectionWindow({...rule,deadline:'2027-02-29'}));
 assert.throws(()=>validateCollectionWindow({...rule,deadline:'2027-04-30',byMeeting:2}));
 assert.equal(collectionDay('2027-02-28T23:30:00.000Z'),'2027-03-01');
});
test('Deux réunions dans le mois, avances, exceptions, dates et écritures non confirmées',()=>{
 const rows=[entries[0],{id:'more',day:'2027-01-22',paid:400},entries[1]];
 assert.equal(collectionAdvice([rule],rows,'m','more',[]).amount,100);
 assert.equal(collectionAdvice([{...rule,frequency:'MEETING'}],rows,'m','more',[]).amount,600);
 assert.equal(due({...rule,carry:true},2,rows).amount,600);
 assert.equal(due({...rule,carry:true},2,[{...entries[0],paid:1700},entries[1]]).amount,0);
 assert.equal(due({...rule,start:'2027-02-01'},1),null);
 assert.equal(due({...rule,end:'2027-02-11'},3),null);
 assert.equal(collectionAdvice([rule,{...rule,start:'2027-02-01',stop:true}],rows,'m','s2',[]),null);
 assert.equal(due(rule,2,rows,null).state,'REVIEW');
 const e={data:{exceptionState:'APPROVED',scope:'MEMBERSHIP',targetRef:'m'}};
 assert.equal(due(rule,2,rows,[e]).state,'REVIEW');e.data.targetRef='other';
 assert.equal(due(rule,2,rows,[e]).amount,500);
 assert.equal(due(rule,2,[{...rows[0],pending:true},rows[2]]).state,'REVIEW');
});
test('Ventilation selon la priorité du règlement, sans déduction automatique',()=>{
 const line=priority=>planLine({kind:'CONTRIBUTION',current:500,advice:due({...rule,priority},2)});
 const blocked=planLine({kind:'CONTRIBUTION',current:500,advice:due(rule,2,entries,null),history:[1100,1100]});
 assert.deepEqual(allocateEnvelope(700,[line(8),blocked,line(2)]),{values:[200,0,500],left:0});
 assert.equal(allocateEnvelope(700,[blocked],'habit').left,700);
});
for(const type of ['mémoire','SQLite'])test('Contrôle des décisions, rejeu et révisions concurrentes en '+type,async()=>{
 const db=type==='SQLite'?new SQLiteD1(':memory:'):null;db?.migrate();
 try{
  const repo=db?new D1PlatformRepository(db):new InMemoryPlatformRepository(),kernel=new PlatformKernel(),rubrics=new RubricKnowledgeService(repo,kernel);
  const ctx=actorId=>kernel.context.set({tenantId:'t',actorId,activeGroupId:'g',groupRoles:[],mandateIds:[],deviceId:'d',sessionId:'s',locale:'fr',timezone:'Africa/Douala',connectivity:'online',requestId:'req'});
  await repo.saveGroup({tenantId:'t',id:'g',createdBy:'a'});
  await repo.saveRubricDefinition({tenantId:'t',groupId:'g',id:'r',version:1,status:'ACTIVE',facets:{medium:'CASH',direction:'INFLOW'}});
  const save=rules=>rubrics.updateOperatingModel({tenantId:'t',groupId:'g',rubricId:'r',model:{ruleRealityStatus:'ALIGNED',targetMode:'OPEN',mandatoryForAbsentees:false,shortfallHandling:'LEAVE_SHORT',payoutMode:'COLLECTED_ONLY',immediateFullPayout:false,custom:{collectionWindows:rules}}});
  ctx('b');await assert.rejects(save([rule]),/FORBIDDEN/);
  ctx('a');assert.equal((await save([rule])).version,2);
  assert.equal((await save([rule])).version,2);
  await assert.rejects(save([{...rule,minimum:900}]),/STALE/);
  const results=await Promise.allSettled(['v2a','v2b'].map(id=>save([rule,{...rule,revision:2,id,start:'2027-07-01'}])));
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await repo.getRubricDefinition('t','g','r')).version,3);
 }finally{db?.close()}
});

import {locateMembers,reviewIndividualDrafts} from '../.build/apps/web/src/individual-sheet-nav.js';
test('Le choix du membre est indépendant de la position, des accents et de la casse',()=>{
 const people=Array.from({length:55},(_,i)=>({memberNumber:i+101,displayName:i===54?'Édith Biya':'Membre '+(i+1)}));
 assert.deepEqual(locateMembers(people,'N° 155'),people.slice(-1));
 assert.deepEqual(locateMembers(people,'biya EDI'),people.slice(-1));
 assert.deepEqual(locateMembers(people,'55'),[]);
});
test('Une annulation, une modification concurrente ou un refus ne provoquent aucun rejeu de fiche',async()=>{
 const texts=[],done=[],rows=[1,2,3].map(target=>({target,current:0,rubric:'Secours',meeting:'Mai'}));
 const opts={rows,member:'Essai',tx:x=>x,fmt:String,review:async()=>true,valid:()=>true,save:async r=>{done.push(r.target);return true},notify:t=>texts.push(t)};
 assert.equal(await reviewIndividualDrafts({...opts,review:async()=>false}),false);assert.deepEqual(done,[]);
 assert.equal(await reviewIndividualDrafts({...opts,valid:r=>r.target!==2}),false);assert.deepEqual(done,[1]);assert.match(texts.at(-1),/1 . 3/);
 assert.equal(await reviewIndividualDrafts({...opts,save:async()=>false}),false);assert.deepEqual(done,[1]);
 assert.equal(await reviewIndividualDrafts({...opts,rows:rows.slice(1)}),true);assert.deepEqual(done,[1,2,3]);
});
