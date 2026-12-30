import test from 'node:test';
import assert from 'node:assert/strict';
import {splitInterestPool,savingsLoanProof,eligibleSavingsDeposits,allocateSavingsYield} from '../.build/packages/savings-yield/src/index.js';
import {applyLoanPayment} from '../.build/packages/completion/src/index.js';

test('Cinq enveloppes restent égales au total pour chaque dernier franc, même à la limite des entiers',()=>{
 const shares=[['classic',3333],['school',3333],['bureau',2222],['borrower',1111],['reserve',1]].map(([key,basisPoints])=>({key,basisPoints}));
 for(const total of [...Array.from({length:1001},(_,i)=>i),Number.MAX_SAFE_INTEGER]){
   const parts=splitInterestPool(total,shares);
   assert.equal(parts.reduce((n,x)=>n+BigInt(x.amount),0n),BigInt(total));
   assert.deepEqual(parts,splitInterestPool(total,[...shares].reverse()).reverse());
 }
 assert.throws(()=>splitInterestPool(1,[{key:'a',basisPoints:5000},{key:'a',basisPoints:5000}]),/SHARE_KEY/);
});
test('Un décaissement confirmé ouvre les droits de la séance aux deux membres, une annulation les retire',()=>{
 const groupId='g',tenantId='t',meetingId='m';
 const e={id:'a',groupId,tenantId,meetingId,currency:'XAF',sourceId:'loan-1',sourceType:'loan',descriptionCode:'LEDGER_LOAN_DISBURSEMENT',createdAt:'2026-01-02',lines:[{debit:5000,credit:0},{credit:5000,debit:0}]};
 const sheet={id:'u',data:{loanId:'loan-1',ledgerEntryId:'a',direction:'OUT',meetingId}};
 const proof=(entries,ms=[{id:'m'}])=>savingsLoanProof('t','g',ms,entries,[{id:'loan-1',data:{borrowerMembershipId:'bob'}}],[sheet,sheet]);
 assert.equal(proof([]).disbursements.length,0);
 assert.equal(proof([e,e]).disbursements.length,1);
 assert.equal(proof([{...e,groupId:'elsewhere'}]).disbursements.length,0);
 assert.equal(proof([e],[{id:'m',status:'cancelled'}]).disbursements.length,0);
 const rev={...e,id:'r',reversalOfEntryId:e.id};
 assert.equal(proof([rev,e]).disbursements.length,0);
 const deposits=[{id:'d1',memberId:'alice',session:1,periodKey:'M',amount:100},{id:'d2',memberId:'bob',session:1,periodKey:'M',amount:200},{id:'d3',memberId:'alice',session:2,periodKey:'N',amount:4000}];
 const valid=eligibleSavingsDeposits(deposits,'LOAN_SESSION_GATE',proof([e]).disbursements.map(x=>x.session),2);
 assert.equal(valid.length,2);
 const allocation=allocateSavingsYield({interestPool:101,deposits:valid,coefficients:{M:1,N:2}});
 assert.deepEqual(allocation.members.map(m=>m.interest),[34,67]);
 assert.equal(eligibleSavingsDeposits(deposits,'ALL_DEPOSITS',[],1).length,2);
});
test('Capital et intérêt remboursés sont distincts, une même preuve ne se cumule pas',()=>{
 const p={id:'p',groupId:'g',tenantId:'t',currency:'XAF',meetingId:'m',sourceId:'loan',sourceType:'loan_repayment',descriptionCode:'LEDGER_LOAN_REPAYMENT',lines:[
 {debit:5500,credit:0},{debit:0,credit:5000,memoCode:'LEDGER_LOAN_REPAYMENT_PRINCIPAL'},{debit:0,credit:500,memoCode:'LEDGER_LOAN_REPAYMENT_INTEREST'}]};
 const proof=entries=>savingsLoanProof('t','g',[{id:'m'}],entries,[],[]);
 const y=proof([p,p]);assert.equal(y.payments.length,1);assert.equal(y.payments[0].principalPaid,5000);assert.equal(y.payments[0].interestPaid,500);
 const reversed=proof([p,{...p,id:'r',reversalOfEntryId:'p'}]);assert.equal(reversed.hasInterest,true);assert.equal(reversed.payments.length,0);
});
test('Remboursements partiels, arriérés distincts, protection du trop-perçu dans les deux ordres',()=>{
 for(const priority of ['CAPITAL_FIRST','INTEREST_FIRST'])for(const principalOutstanding of [0,1000,123456])for(const unpaidInterest of [0,13,10000]){
   const accrued=Math.round(principalOutstanding*.05),total=principalOutstanding+unpaidInterest+accrued;
   const allocate=paymentAmount=>applyLoanPayment({principalOutstanding,unpaidInterest,rateBasisPointsPerPeriod:500,priority,paymentAmount});
   for(const payment of [0,Math.floor(total/2),total]){
     const v=allocate(payment);assert.equal(v.interestAccrued,accrued);assert.equal(v.principalPaid+v.interestPaid,payment);
     assert.equal(v.remainingPrincipal+v.unpaidInterestAfter,total-payment);
   }
   assert.throws(()=>allocate(total+1),/EXCEEDS/);
 }
});
