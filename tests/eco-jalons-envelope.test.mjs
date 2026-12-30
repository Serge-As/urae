import test from 'node:test';
import assert from 'node:assert/strict';
import {planLine,parseFrancs,allocateEnvelope,reviewEnvelope,envelopeDebt} from '../apps/web/src/member-envelope.js';
import {projectTontineContribution} from '../.build/packages/rubrics/src/contribution-position.js';
const ordinary=(current=0,history=[2500,3000,3500])=>planLine({id:'s',kind:'CONTRIBUTION',current,history});
const loan=(limit=1000)=>planLine({id:'l',kind:'REPAYMENT',current:500,position:{kind:'REPAYMENT',maximumPayment:limit,totalDue:2000}});
const turn=(paidTotal,eligible=true)=>planLine({id:'t',kind:'TONTINE',current:500,position:{kind:'TONTINE',configured:true,applies:true,...projectTontineContribution({eligible,shares:2,perShare:1000,sessions:3,currentCash:500,paidTotal})}});
test('Enveloppe de 6 000 F • le complément proposé conserve les montants saisis et déduit les avances',()=>{
  const lines=[ordinary(200),loan(),turn(2500)];
  const {values,left}=allocateEnvelope(6000,lines);
  assert.deepEqual(values,[1500,1000,3500]);assert.equal(left,0);
  const reviewed=reviewEnvelope(6000,lines,[1000,0,3500]);
  assert.equal(reviewed.left,1500);assert.deepEqual(reviewed.changes.map(c=>c.target),[1200,4000]);
  assert.equal(turn(6500).blocked,true);assert.equal(turn(5300).limit,700);assert.equal(turn(900,false).reason,'excluded');
  assert.equal(ordinary(200).current,200);
});
test('Deux rubriques de remboursement ne peuvent pas prendre la même dette deux fois',()=>{
  const lines=[loan(),loan(2000)];
  assert.deepEqual(allocateEnvelope(6000,lines),{values:[1000,0],left:5000});
  assert.equal(reviewEnvelope(3500,lines,[1000,500]).error,'duplicateLoan');
  assert.equal(reviewEnvelope(3500,lines,[1001,0]).error,'limit');
  assert.equal(reviewEnvelope(500,lines,[501,0]).error,'over');
  assert.equal(reviewEnvelope(500,lines,[500.25,0]).error,'integer');
});
test('Aucune proposition sur une sortie, une dette inconnue, une correction en attente ou une série insuffisante',()=>{
  const bad=[{kind:'LOAN'},{kind:'OUTFLOW'},{kind:'REPAYMENT'},{kind:'TONTINE'},{kind:'CONTRIBUTION',pending:true}].map(row=>planLine({current:0,history:[400,400],...row}));
  assert.ok(bad.every(r=>r.blocked));assert.equal(allocateEnvelope(15000,bad).left,15000);
  for(const history of [[2000],[null,1000],[0,2000,0]])assert.equal(ordinary(0,history).habit,0);
  assert.deepEqual(allocateEnvelope(6000,[loan(),ordinary(1000)],'habit'),{values:[0,2000],left:4000});
  assert.equal(parseFrancs('6 000'),6000);for(const v of ['','3 55','1.2','-3','1e3','9007199254740992'])assert.equal(parseFrancs(v),null);
});
test('Dette du membre isolée, intérêts futurs séparés et total inconnu jamais ramené à zéro',()=>{
  const src={members:[{id:'a'}],loanDebts:[{memberId:'a',principal:8000,interest:125,nextInterestProjected:90},{memberId:'b',principal:70000,interest:30}],otherDebts:[{memberId:'a',amount:300}]};
  assert.deepEqual(envelopeDebt(src,'a'),{principal:8000,interest:125,next:90,other:300});
  assert.equal(envelopeDebt(src,'b'),null);assert.equal(envelopeDebt({},'a'),null);assert.equal(envelopeDebt({...src,loanDebts:[{memberId:'a'}]},'a'),null);
});
test('Le montant remis est conservé au franc près pour chaque répartition et chaque refus partiel',()=>{
 for(let n=1;n<17000;n+=13){
   const rows=[ordinary(n%11),loan(n%2000),turn(500+n%6500)];
   for(const mode of ['due','habit']){
     const r=allocateEnvelope(n,rows,mode),a=reviewEnvelope(n,rows,r.values);
     assert.equal(a.left,r.left);assert.equal(a.changes.reduce((sum,x)=>sum+x.target-x.current,a.left),n);
     const reduced=reviewEnvelope(n,rows,r.values.map((v,i)=>i===1?0:v));
     assert.equal(reduced.left,a.left+r.values[1]);
   }
 }
});
