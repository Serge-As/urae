import test from 'node:test';
import assert from 'node:assert/strict';
import {ConnectedApplication} from '../.build/packages/application/src/index.js';
import {Outbox} from '../.build/packages/offline/src/index.js';

const target=(name,member='a',rubric='savings',offline=true)=>({
  actorId:'manager',tenantId:'tenant',type:'FINANCIAL_CELL_CORRECTION_PROPOSAL_V2',idempotencyKey:'cell-target:'+name,
  payload:{meetingId:'meeting',groupId:'group',membershipId:member,rubricId:rubric,recordedOffline:offline,
    baselineValue:1000,baselineVersion:1,targetAmount:2500}
});
test('Postponing one divergent total holds only its cell and passage, preserving independent durable entries',async()=>{
  const app=new ConnectedApplication({actorId:'manager',tenantId:'tenant'});
  app.selectGroup('group');
  const sent=[];
  app.persistOutbox=async()=>{};
  app.request=async(_url,{body})=>{sent.push(JSON.parse(body).idempotencyKey);return {accepted:true,stored:true,canonicalAmount:2500,cellVersion:2};};
  app.financialCellSnapshot=async()=>({generatedAt:new Date().toISOString(),watermark:'3',cells:[
    {meetingId:'meeting',membershipId:'a',rubricId:'savings',amount:3900,cellVersion:3},
    {meetingId:'meeting',membershipId:'b',rubricId:'savings',amount:1000,cellVersion:1}
  ]});
  const original=app.outbox.enqueue(target('disputed'));
  app.outbox.enqueue(target('independent','b'));
  const preview=await app.previewOfflineFinancialConfrontation();
  assert.equal(preview.rows.length,2);
  assert.equal(app.financialReviewPending('meeting','a'),true);
  assert.equal(app.financialReviewPending('meeting','b'),false);
  app.outbox.enqueue(target('same-member','a','aid',false));
  app.outbox.enqueue({...target('passage'),type:'FINANCIAL_WORK_V1',payload:{groupId:'group',meetingId:'meeting',membershipId:'a',action:'close'}});
  await app.syncOutbox();
  assert.deepEqual(sent,['cell-target:independent','cell-target:same-member']);
  assert.equal(app.outboxItems().find(x=>x.id===original.id).attempts,0);
  const held=preview.rows.filter(r=>r.outboxId===original.id);
  await app.resolveOfflineFinancialConfrontation({...preview,rows:held},{applyIds:[],keepServerIds:[original.id]});
  await app.syncOutbox();
  assert.deepEqual(sent,['cell-target:independent','cell-target:same-member','cell-target:passage']);
  assert.equal(app.outboxItems().find(x=>x.id===original.id).status,'CANCELLED');
  assert.equal(app.financialReviewPending('meeting','a'),false);
});

test('A review established in the middle of a drain is checked again before transport',async()=>{
  const q=new Outbox();
  q.enqueue(target('first','b'));const second=q.enqueue(target('review'));
  const seen=[];let hold=false;
  const send=async x=>{seen.push(x.idempotencyKey);hold=true;return{ok:true}};
  await q.sync(send,item=>!hold||item.id!==second.id);
  assert.deepEqual(seen,['cell-target:first']);
  assert.equal(q.list().find(r=>r.id===second.id).attempts,0);
  await q.sync(send);
  assert.deepEqual(seen,['cell-target:first','cell-target:review']);
});

test('A stale server version is recoverable even when the original validation was online',async()=>{
  const app=new ConnectedApplication({actorId:'manager',tenantId:'tenant'});app.selectGroup('group');
  const item=app.outbox.enqueue(target('conflict','a','savings',false));
  app.outbox.restore([{...item,status:'CONFLICT',lastError:'CELL_VERSION_CONFLICT'}]);
  app.financialCellSnapshot=async()=>({generatedAt:new Date().toISOString(),watermark:'5',cells:[
    {meetingId:'meeting',membershipId:'a',rubricId:'savings',amount:5000,cellVersion:5}
  ]});
  const result=await app.previewOfflineFinancialConfrontation();
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].canonicalAmount,5000);
  assert.equal(result.rows[0].requiresReview,true);
  app.selectGroup('other');
  assert.equal(app.financialReviewPending('meeting','a'),false);
  assert.equal(app.pendingFinancialCellTargets().length,0);
});

test('An explicitly offline target in another group stays available for comparison in its own group',async()=>{
  const app=new ConnectedApplication({actorId:'manager',tenantId:'tenant'});
  app.persistOutbox=async()=>{};app.selectGroup('other');
  const item=app.outbox.enqueue(target('separate-group'));
  let sent=0;app.request=async()=>{sent++;return{accepted:true,stored:true};};
  await app.syncOutbox();
  assert.equal(sent,0);
  assert.equal(app.outboxItems()[0].attempts,0);
  app.selectGroup('group');
  assert.equal(app.pendingFinancialCellTargets()[0].outboxId,item.id);
});
