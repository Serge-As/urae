import {makeId,hasManagerRole,type Group,type Membership,type WorkspaceRecord,type AuditEvent} from '../../contracts/src/index.js';
import type {PlatformRepository} from '../../repositories/src/index.js';

export const handoverModule='GROUP.MANAGER_HANDOVER';
type Input={action?:string;proposal?:string;from?:string;to?:string;decision?:string;fromRevision?:number;toRevision?:number};
export async function managementHandover(repo:PlatformRepository,group:Group,actor:string,input?:Input){
  const tenantId=group.tenantId,groupId=group.id,id='manager_change_'+groupId;
  const previous=await repo.getWorkspaceRecord(tenantId,id),owner=group.createdBy===actor;
  if(previous&&(previous.groupId!==groupId||previous.moduleId!==handoverModule||previous.createdBy!==group.createdBy))throw Error('FORBIDDEN_SCOPE');
  const visible=(r:WorkspaceRecord)=>owner||r.data.recipient===actor||r.data.outgoing===actor;
  if(!input)return previous&&visible(previous)?previous:null;
  const now=new Date().toISOString(),action=input.action;
  const members=await repo.listMemberships(tenantId,groupId);
  const active=(key:unknown)=>members.find(m=>m.id===key&&m.status==='active');
  const before:Membership[]=[],after:Membership[]=[];
  const rev=(m:Membership)=>m.lifecycleRevision??0;
  let record:WorkspaceRecord;
  if(action==='PROPOSE'){
    if(!owner)throw Error('FORBIDDEN_SCOPE');
    if(previous?.status==='DRAFT'){
      if(previous.data.from===input.from&&previous.data.to===input.to&&previous.data.decision===input.decision?.trim())return previous;
      throw Error('HANDOVER_PENDING');
    }
    if((previous?.data.proposal??'')!==(input.proposal??''))throw Error('STALE_MEMBERSHIP_VERSION');
    const a=active(input.from),b=active(input.to),decision=String(input.decision??'').trim();
    if(!a||!b||a.userId===b.userId||(!a.roles.includes('manager')&&a.userId!==group.createdBy)
       ||b.userId===group.createdBy||hasManagerRole(b.roles)||decision.length<3||decision.length>180)throw Error('INVALID_HANDOVER');
    if(rev(a)!==input.fromRevision||rev(b)!==input.toRevision)throw Error('STALE_MEMBERSHIP_VERSION');
    before.push(a,b);
    record={id,tenantId,groupId,moduleId:handoverModule,title:'Passation de gestion',status:'DRAFT',tags:['manager-handover'],createdBy:actor,createdAt:now,updatedAt:now,
      data:{proposal:makeId('passation'),from:a.id,to:b.id,outgoing:a.userId,recipient:b.userId,fromRevision:rev(a),toRevision:rev(b),decision,state:'PROPOSED',founderRetained:a.userId===group.createdBy}};
  }else{
    if(!previous||previous.data.proposal!==input.proposal||!['ACCEPT','DECLINE','CANCEL'].includes(action??''))throw Error('INVALID_HANDOVER');
    if(action==='CANCEL'?!owner:previous.data.recipient!==actor)throw Error('FORBIDDEN_SCOPE');
    const state=action==='ACCEPT'?'ACCEPTED':action==='DECLINE'?'DECLINED':'CANCELLED';
    if(previous.data.state===state)return previous;
    if(previous.status!=='DRAFT')throw Error('HANDOVER_CLOSED');
    if(action==='ACCEPT'){
      const a=active(previous.data.from),b=active(previous.data.to);
      if(!a||!b||a.userId!==previous.data.outgoing||b.userId!==actor||rev(a)!==previous.data.fromRevision||
         rev(b)!==previous.data.toRevision||hasManagerRole(b.roles)||(!a.roles.includes('manager')&&a.userId!==group.createdBy))throw Error('STALE_MEMBERSHIP_VERSION');
      before.push(a,b);
      const change=(m:Membership,roles:string[])=>({...m,roles:[...new Set(roles)],lifecycleUpdatedBy:actor,lifecycleUpdatedAt:now,
        lifecycleReason:'Passation · '+previous.data.decision,lifecycleRevision:rev(m)+1});
      // Only the operational manager title is transferred. The founder and
      // independently elected officers keep their other mandates.
      after.push(change(a,[...a.roles.filter(x=>x!=='manager'),'member']),change(b,[...b.roles,'member','manager']));
    }
    record={...previous,updatedAt:now,status:action==='ACCEPT'?'DONE':'ARCHIVED',data:{...previous.data,state,answeredBy:actor}};
  }
  const compact=(m:Membership)=>({id:m.id,revision:rev(m),roles:m.roles});
  const audit:AuditEvent={id:makeId('audit'),tenantId,actorId:actor,at:now,action:'GROUP_HANDOVER_'+record.data.state,
    targetType:'group_handover',targetId:id,before:before.map(compact),after:after.map(compact),
    metadata:{groupId,proposal:record.data.proposal,from:record.data.from,to:record.data.to,decision:record.data.decision,approvedBy:group.createdBy}};
  await repo.commitManagementChange({previous,record,before,after,audit});
  return record;
}
