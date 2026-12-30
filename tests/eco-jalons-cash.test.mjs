import test from 'node:test';
import assert from 'node:assert/strict';
import {meetingCash} from '../apps/web/src/meeting-cash.js';
const m={id:'m',tenantId:'t',groupId:'g',openedAt:'2026-01-02T10:00:00Z',closedAt:'2026-01-02T14:00:00Z'};
function fixture(){
 const entries=[['09',6500,'old'],['10',2000,'m'],['11',-500,'m'],['12',-200,'other'],['13',-300,'m'],['14',100,'m'],['15',-100,'m']].map(([hour,amount,meetingId])=>({
  ...m,id:hour,meetingId,createdAt:'2026-01-02T'+hour+':00:00Z',currency:'XAF',
  lines:[{accountId:'cash',debit:Math.max(amount,0),credit:Math.max(-amount,0)},{accountId:'debt',credit:Math.max(amount,0),debit:Math.max(-amount,0)}]
 }));
 return {entries,cashAccountIds:['cash'],postedCount:entries.length,postedCash:7500,receipts:[{localPending:true,meetingId:'m',netAmount:500}]};
}
test('Le solde historique distingue les mouvements concomitants, les corrections tardives et les intentions locales',()=>{
 const r=meetingCash(m,fixture());
 assert.deepEqual([r.opening,r.inflow,r.outflow,r.other,r.closing,r.late,r.pending,r.items.length],[6500,2100,800,-200,7600,-100,1,5]);
});
test('Un grand livre partiel, incohérent ou hors groupe ne devient jamais une fausse caisse vide',()=>{
 for(const change of [v=>v.entries.pop(),v=>v.postedCash++,v=>v.entries[0].tenantId='x',v=>v.entries[0].groupId='x',v=>v.entries[1].id=v.entries[0].id,v=>v.entries[0].createdAt='?',v=>delete v.cashAccountIds]){
  const v=fixture();change(v);assert.equal(meetingCash(m,v),null);
 }
 assert.equal(meetingCash(m,{entries:[],postedCount:0,postedCash:0,cashAccountIds:[]}).closing,0);
});

test('La variation de caisse explique indépendamment la séance et les autres écritures du groupe',()=>{
 const s=meetingCash(m,fixture());assert.equal(s.net,1300);assert.equal(s.variation,1100);
 assert.equal(s.opening+s.net+s.other,s.closing);
 assert.equal(s.closing+s.late,7500);
});
