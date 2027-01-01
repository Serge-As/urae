import test from 'node:test';
import assert from 'node:assert/strict';
import {InMemoryPlatformRepository,D1PlatformRepository} from '../.build/packages/repositories/src/index.js';
import {SQLiteD1} from '../scripts/sqlite-d1.mjs';
import {managementHandover} from '../.build/packages/domain/src/management-handover.js';
import {planRoster,prepareGroup} from '../.build/apps/web/src/group-paths.js';

const group={id:'g',tenantId:'t',createdBy:'a'},people=['a','b','c','d'];
const request={action:'PROPOSE',from:'mb',to:'mc',fromRevision:0,toRevision:0,decision:'PV 9'};
async function seed(repo){
 await repo.saveGroup(group);
 for(const id of people)await repo.saveMembership({tenantId:'t',groupId:'g',id:'m'+id,userId:id,roles:id==='a'?['founder','manager']:id==='b'?['manager']:['member'],status:'active'});
 return (actor,body)=>managementHandover(repo,group,actor,body);
}
for(const type of ['mémoire','SQLite']){
 test('Passation atomique, privée et rejouable en '+type,async()=>{
 const db=type==='SQLite'?new SQLiteD1(':memory:'):null;
 try{
 db?.migrate();const repo=db?new D1PlatformRepository(db):new InMemoryPlatformRepository();
 const run=await seed(repo),member=id=>repo.getMembership('t','g','m'+id);
 await assert.rejects(run('b',request),/FORBIDDEN/);
 await assert.rejects(run('a',{...request,to:'ma'}),/INVALID_HANDOVER/);
 let record=await run('a',request);const proposal=record.data.proposal;
 assert.equal((await run('d')),null);assert.equal((await run('c')).status,'DRAFT');
 await assert.rejects(run('d',{action:'ACCEPT',proposal}),/FORBIDDEN/);
 await assert.rejects(run('a',{action:'ACCEPT',proposal}),/FORBIDDEN/);
 assert.deepEqual((await member('b')).roles,['manager']);
 assert.deepEqual((await member('c')).roles,['member']);
 const attempts=await Promise.allSettled([run('c',{action:'ACCEPT',proposal}),run('a',{action:'CANCEL',proposal})]);
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
 if((await run('a')).status==='ARCHIVED'){
   assert.deepEqual((await member('c')).roles,['member']);assert.deepEqual((await member('b')).roles,['manager']);
   record=await run('a',{...request,proposal});await run('c',{action:'ACCEPT',proposal:record.data.proposal});
 }
 await run('c',{action:'ACCEPT',proposal:record.data.proposal});
 assert.deepEqual((await member('c')).roles,['member','manager']);
 assert.deepEqual((await member('b')).roles,['member']);assert.equal((await member('b')).lifecycleRevision,1);
 assert.equal((await repo.listAudit('t')).filter(x=>x.action==='GROUP_HANDOVER_ACCEPTED').length,1);
 const next=await run('a',{...request,from:'ma',to:'md',proposal:record.data.proposal});
 const accept=await run('d',{action:'ACCEPT',proposal:next.data.proposal});
 assert.ok((await member('a')).roles.includes('founder'));assert.equal(accept.status,'DONE');
 }finally{db?.close()}
 });
}
test('Une modification entre proposition et réponse impose un nouvel examen',async()=>{
 const repo=new InMemoryPlatformRepository(),run=await seed(repo),p=(await run('a',request)).data.proposal;
 repo.saveMembership({...repo.getMembership('t','g','mc'),lifecycleRevision:1});
 await assert.rejects(run('c',{action:'ACCEPT',proposal:p}),/STALE/);
 assert.deepEqual(repo.getMembership('t','g','mb').roles,['manager']);
 await run('c',{action:'DECLINE',proposal:p});
 await assert.rejects(run('c',{action:'ACCEPT',proposal:p}),/CLOSED/);
});
test('Création rapide, contrôle de la capacité, homonymes et reprise des noms',()=>{
 const v={name:'Association du marché',rubric:'Cotisation',people:'10',sessions:'10',kind:'rotating_tontine',shares:'12',amount:'1000',origin:'NEW',cadence:'MONTHLY'};
 const r=prepareGroup(v);assert.equal(r.plan.potCount,2);assert.equal(r.total,120000);
 assert.throws(()=>prepareGroup({...v,shares:8}),/NUMBER/);
 assert.throws(()=>prepareGroup({...v,origin:'IMPORT_EXISTING'}),/EXERCISE/);
 assert.throws(()=>prepareGroup(v,[{name:'Association du marche'}]),/EXISTS/);
 const z=planRoster('Nom;autre\nAline;2\nRosa\nRosa\nJoel',[{displayName:'Aline',status:'active'},{displayName:'Joël',status:'active'}]);
 assert.deepEqual(z,{same:['Aline'],add:['Rosa'],review:['Rosa','Joel']});
});

import {applyLoanPayment} from '../.build/packages/completion/src/index.js';
import {allocateSavingsYield,splitInterestPool,eligibleSavingsDeposits} from '../.build/packages/savings-yield/src/index.js';
import {meetingPlans} from '../.build/packages/domain/src/member-meeting-plan.js';
import {contributionPlan,projectScenario,calendarFile} from '../.build/apps/web/src/scenario-engine.js';
const math={applyLoanPayment,allocateSavingsYield,splitInterestPool,eligibleSavingsDeposits};
const row=(kind,amount,opts={})=>({member:'a',rubric:'r',period:1,kind,amount,include:true,...opts});
const run=(rows,distribution=null,cash=100000)=>projectScenario({people:[{id:'a'},{id:'b'}],rows,cash,distribution},math);
test('Séance privée, capital, arriérés, rejet partiel et absence de double intérêt',()=>{
 const rows=[row('LOAN',10000),row('ACCRUE',0,{rate:500}),row('REPAYMENT',6000),
  row('ACCRUE',0,{period:2,rate:500}),row('REPAYMENT',4600,{period:2,priority:'INTEREST_FIRST'}),
  row('FINE',700),row('SETTLE',400),row('SETTLE',400),row('EXPENSE',1000,{include:false})];
 const v=run(rows),a=v.positions.get('a');
 assert.deepEqual([a.principal,a.interest,a.debt,v.earning,v.balance],[100,0,300,700,101000]);
 assert.equal(v.alerts[0].reason,'DEBT');assert.equal(v.alerts.length,1);
 assert.equal(v.events[2].allocation.interestPaid,0);
 assert.deepEqual(contributionPlan(rows,'a'),{total:6000,entries:[{rubricId:'r',amount:6000}]});
 assert.deepEqual([run(rows,null,null).balance,run(rows,null,0).alerts[0].reason],[null,'CASH']);
 assert.throws(()=>run([row('SAVINGS',9007199254740992)]),/NUMBER/);
});
test('Intérêts fictifs et enveloppes au franc près, prêt en séance et prêt écarté',()=>{
 const rows=[row('SAVINGS',5000),row('SAVINGS',3000,{member:'b'}),row('LOAN',6000,{member:'b'}),row('SAVINGS',10000,{period:2}),row('WITHDRAW',2000,{period:2})];
 const conf={total:1001,share:9000,gate:true,through:2,method:'TIME'};
 const v=run(rows,conf);assert.equal(v.envelopes,16901);
 assert.equal(v.distributed+v.reserve,1001);assert.equal(v.balance,110000);
 assert.equal(v.positions.get('a').rights,451);assert.equal(v.positions.get('b').rights,450);
 const z=run(rows.map(r=>({...r,include:r.kind!=='LOAN'})),conf);
 assert.equal(z.undistributed,901);assert.equal(z.distributed,0);
 assert.equal(v.closingAfterPayout,93099);
});
test('Tontine, égalité individuelle par rubrique avant frais et pots antérieurs distincts de la caisse',()=>{
 const rows=[row('PRIOR_PAID',700),row('PRIOR_POT',300),row('TONTINE',300),row('POT',700),row('FEE',50),row('POT',700,{rubric:'s'}),row('TONTINE',700,{member:'b',rubric:'s'})];
 const v=run(rows),a=v.positions.get('a').tontines;
 assert.deepEqual(a.get('r'),{paid:1000,gross:1000,fees:50,difference:0,net:950});
 assert.equal(v.balance,99650);assert.equal(a.get('s').difference,-700);
 assert.equal(v.positions.get('b').tontines.get('s').difference,700);
 assert.equal(run([row('REPAYMENT',500)]).income,0);
});
test('Rappels privés avant et le jour même sans doubler les alertes',()=>{
 const s=calendarFile(new Date('2027-01-10T09:00:00+01:00'),[1440,60,0,60],'id');
 assert.equal((s.match(/BEGIN:VALARM/g)||[]).length,3);assert.match(s,/DTSTART:20270110T080000Z/);assert.match(s,/TRIGGER:-PT0M/);
});
for(const type of ['mémoire','SQLite'])test('Intentions privées de séance, retrait et conflit de gestion en '+type,async()=>{
 const db=type==='SQLite'?new SQLiteD1(':memory:'):null;
 try{
 db?.migrate();const repo=db?new D1PlatformRepository(db):new InMemoryPlatformRepository();
 await seed(repo);
 const meeting={tenantId:'t',groupId:'g',id:'s',status:'open'};
 await repo.saveMeeting(meeting);
 await repo.saveRubricDefinition({id:'r',groupId:'g',tenantId:'t',status:'ACTIVE',facets:{medium:'CASH',direction:'INFLOW'}});
 const p=(actor,input)=>meetingPlans(repo,group,actor,'s',input);
 const share={action:'SHARE',expectedVersion:0,membershipId:'mc',entries:[{rubricId:'r',amount:1000}]};
 await assert.rejects(p('d',share),/FORBIDDEN/);
 await assert.rejects(p('c',{...share,entries:[...share.entries,...share.entries]}),/INVALID/);
 await p('c',share);
 assert.equal((await p('d')).rows.length,0);assert.equal((await p('a')).rows.length,1);
 const review={action:'REVIEW',expectedVersion:1,membershipId:'mc'};
 await assert.rejects(p('d',review),/FORBIDDEN/);
 await p('c',{...review,action:'WITHDRAW'});
 await assert.rejects(p('b',review),/STALE/);
 assert.equal((await p('a')).rows[0].data.entries,'[]');
 await p('c',{...share,expectedVersion:2});
 const results=await Promise.allSettled(['a','b'].map(id=>p(id,{...review,expectedVersion:3})));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 await repo.saveMeeting({...meeting,status:'closed'});
 await assert.rejects(p('c'),/MEETING_NOT_OPEN/);
 }finally{db?.close()}
});

test('Tontine mixte, valorisation par article sans fabriquer un encaissement',()=>{
 const v=run([row('KIND_IN',500,{unit:'kg',quantity:4}),row('KIND_OUT',700,{unit:'sac',quantity:3}),row('TONTINE',100),row('FEE',20)]);
 const a=v.positions.get('a');
 assert.equal(a.cycles.get('r'),0);assert.equal(a.goods.size,2);assert.equal(v.balance,100120);
 assert.equal(v.income,120);assert.equal(a.tontines.get('r').fees,20);
 assert.throws(()=>run([row('KIND_OUT',1,{unit:'',quantity:1})]),/RUBRIC/);
});

import {deviceCapacity} from '../.build/apps/web/src/device-capacity.js';
test('Quota et récupération, distinguer les autres groupes et écarter les autres comptes',()=>{
 const item=(status,g='g',actorId='a',tenantId='t')=>({actorId,tenantId,payload:{groupId:g},status,createdAt:'2026-12-01T18:00:00Z'});
 const identity={group:'g',actor:'a',tenant:'t'};
 const items=[item('PENDING'),item('CONFLICT'),item('CONFIRMED'),item('CANCELLED'),item('FAILED','g2'),item('PENDING','g','b'),item('PENDING','g','a','t2')];
 const x=deviceCapacity({usage:75,quota:100},items,identity,2);
 assert.deepEqual([x.low,x.available,x.pending,x.blocked,x.outside,x.drafts],[true,25,2,1,1,2]);
 assert.equal(x.queuedBytes,Buffer.byteLength(items.slice(0,2).map(x=>JSON.stringify(x)).join('\n')));
 assert.equal(deviceCapacity({},items,identity).available,null);
 assert.equal(deviceCapacity({quota:1000},items,identity).available,null);
});

import {createEcoVault,openEcoVault,parseVaultContents} from '../.build/packages/offline-sovereign/src/index.js';
test('Sauvegarde lisible avec champs optionnels, y compris sur la copie historique',async()=>{
 const note='Note "texte:undefined," inchangée';
 const state={note,unfilled:undefined,zero:0,cancelled:false,values:[null,0,undefined,'undefined']};
 const snapshot={tenantId:'t',groupId:'g',appVersion:'test',exportedAt:'2026-12-31T08:00:00Z',state};
 const saved=await createEcoVault('Test-de-copie-2026!',snapshot,[],[]);
 const opened=await openEcoVault('Test-de-copie-2026!',saved);
 assert.deepEqual(opened.snapshot,snapshot);
 const legacy='{"snapshot":{"note":'+JSON.stringify(note)+',"optional":undefined,"present":0},"events":[],"relayKeys":[]}';
 assert.deepEqual(parseVaultContents(legacy).snapshot,{note,optional:undefined,present:0});
 assert.throws(()=>parseVaultContents('{"snapshot":undefined,"error":bad}'),/INVALID/);
});
