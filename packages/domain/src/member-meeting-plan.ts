import {hasManagerRole,makeId,type Group,type WorkspaceRecord,type AuditEvent} from '../../contracts/src/index.js';
import type {PlatformRepository} from '../../repositories/src/index.js';

export const meetingPlanModule='MEMBER.MEETING_PLAN';
const key=(meeting:string,member:string)=>'meeting_plan_'+meeting.length+'_'+meeting+'_'+member;
type Entry={rubricId:string;amount:number};
// One current intention per membership and meeting. These records are never receipts.
export async function meetingPlans(repo:PlatformRepository,group:Group,actor:string,meetingId:string,input?:Record<string,unknown>){
  const {tenantId,id:groupId}=group;
  const [meeting,members]=await Promise.all([repo.getMeeting(tenantId,groupId,meetingId),repo.listMemberships(tenantId,groupId)]);
  if(!meeting||meeting.status!=='open')throw Error('MEETING_NOT_OPEN');
  const active=members.filter(m=>m.status==='active'),me=active.find(m=>m.userId===actor);
  if(!me)throw Error('FORBIDDEN_SCOPE');
  const manages=group.createdBy===actor||hasManagerRole(me.roles);
  const own=key(meetingId,me.id);
  if(!input){
    const rows=manages?await repo.listWorkspaceRecords(tenantId,meetingPlanModule,groupId):[await repo.getWorkspaceRecord(tenantId,own)];
    const authors=new Map(active.map(m=>[m.id,m.userId]));
    return {rows:rows.filter((r):r is WorkspaceRecord=>!!r&&r.moduleId===meetingPlanModule&&r.groupId===groupId&&
      r.data.meetingId===meetingId&&authors.get(String(r.data.membershipId))===r.createdBy&&(manages||r.createdBy===actor&&r.id===own)),changed:false};
  }
  const action=input.action;
  if(action!=='SHARE'&&action!=='WITHDRAW'&&action!=='REVIEW'&&action!=='RETURN')throw Error('INVALID_PLAN');
  const review=action==='REVIEW'||action==='RETURN';
  const who=review?active.find(m=>m.id===input.membershipId):me;
  if(!who||review&&!manages||!review&&input.membershipId!==me.id)throw Error('FORBIDDEN_SCOPE');
  const id=key(meetingId,who.id),previous=await repo.getWorkspaceRecord(tenantId,id);
  if(previous&&(previous.createdBy!==who.userId||previous.groupId!==groupId||previous.moduleId!==meetingPlanModule))throw Error('FORBIDDEN_SCOPE');
  const version=Number(previous?.data.version??0);
  if(input.expectedVersion!==version)throw Error('STALE_PLAN');
  if(review&&previous?.status!=='ACTIVE'||action==='WITHDRAW'&&(!previous||previous.status==='ARCHIVED'))throw Error('STALE_PLAN');
  const entries:Entry[]=[];
  if(action==='SHARE'){
    if(!Array.isArray(input.entries)||!input.entries.length||input.entries.length>120)throw Error('INVALID_PLAN');
    const allowed=new Set((await repo.listRubricDefinitions(tenantId,groupId)).filter(r=>r.status==='ACTIVE'&&r.facets.medium==='CASH'&&
      (r.facets.direction==='INFLOW'||r.facets.direction==='MIXED'&&r.activityPlan?.contributionMode==='MONEY')&&r.activityPlan?.kind!=='LOAN').map(r=>r.id));
    let total=0;
    for(const entry of input.entries){
      if(!entry||!allowed.delete(entry.rubricId)||!Number.isSafeInteger(entry.amount)||entry.amount<1||!Number.isSafeInteger(total+=entry.amount))throw Error('INVALID_PLAN');
      entries.push({rubricId:entry.rubricId,amount:entry.amount});
    }
  }
  const now=new Date().toISOString();
  const record:WorkspaceRecord={id,tenantId,groupId,moduleId:meetingPlanModule,createdBy:who.userId,createdAt:previous?.createdAt??now,updatedAt:now,
    title:'Intention de séance',tags:['meeting-proposal'],status:action==='SHARE'?'ACTIVE':action==='WITHDRAW'?'ARCHIVED':'DONE',
    data:{membershipId:who.id,meetingId,version:version+1,action,entries:review?String(previous!.data.entries):JSON.stringify(entries)}};
  const audit:AuditEvent={id:makeId('audit'),tenantId,actorId:actor,at:now,action:'MEETING_PLAN_'+action,targetType:'meeting_plan',
    targetId:id,metadata:{groupId,meetingId,version:version+1}};
  await repo.commitManagementChange({previous,record,before:who.id===me.id?[me]:[me,who],after:[],audit});
  return {rows:[record],changed:true};
}
