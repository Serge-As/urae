import {hasManagerRole,normalizeRoleCode} from '../../contracts/src/index.js';
import type {D1DatabaseLike} from '../../repositories/src/index.js';

export type CapabilityHealth='UNKNOWN'|'PASS'|'DEGRADED'|'FAIL';
export interface ControlCapability {
  id:string; labelFr:string; labelEn:string; declaredStatus:string; lot:string; workspace:string;
  health:CapabilityHealth; healthNote?:string; lastCheckedAt?:string; updatedAt:string;
  monitoringState:'TO_CONFIGURE'|'ACTIVE'; codeStage:'SPECIFIED'|'IMPLEMENTED'; deploymentStage:'UNKNOWN'|'DEPLOYED'; fieldStage:'NOT_VERIFIED'|'FIELD_ACCEPTED';
}
export interface ControlItem {
  id:string; type:'CONTENT'|'INCIDENT'; key:string; title:string; status:string; priority:'LOW'|'NORMAL'|'HIGH'|'CRITICAL';
  data:Record<string,unknown>; createdAt:string; updatedAt:string;
}
export interface FounderControlSnapshot {
  generatedAt:string;
  platform:{groups:number;memberships:number;workspaceRecords:number;openComplaints:number;audits:number};
  capabilities:ControlCapability[];
  content:ControlItem[];
  incidents:ControlItem[];
  complaints:Array<{id:string;tenantId?:string;groupId?:string;status:string;summary:string;openedAt:string;openedBy:string}>;
  supervisionRule:'CATALOG_AUTO_REGISTER';
}
const now=()=>new Date().toISOString();
const clean=(v:string,max=1000)=>v.trim().replace(/\s+/g,' ').slice(0,max);
const validPriority=(v:string):ControlItem['priority']=>['LOW','NORMAL','HIGH','CRITICAL'].includes(v)?v as ControlItem['priority']:'NORMAL';
const validHealth=(v:string):CapabilityHealth=>['UNKNOWN','PASS','DEGRADED','FAIL'].includes(v)?v as CapabilityHealth:'UNKNOWN';
interface Row{[key:string]:unknown}

export class FounderControlStore{
  constructor(public db:D1DatabaseLike){}

  async isPlatformOwner(accountId:string):Promise<boolean>{
    if(!accountId)return false;
    const row=await this.db.prepare("SELECT account_id FROM platform_control_owners WHERE account_id=? LIMIT 1").bind(accountId).first<{account_id:string}>();
    return Boolean(row?.account_id);
  }

  async syncCapabilities(capabilities:Array<{id:string;labelFr:string;labelEn:string;status:string;lot:string;workspace:string}>):Promise<void>{
    const stamp=now();
    const sql="INSERT INTO founder_control_items (id,item_type,item_key,title,status,priority,data_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(item_type,item_key) DO UPDATE SET title=excluded.title,data_json=json_set(founder_control_items.data_json,'$.labelFr',json_extract(excluded.data_json,'$.labelFr'),'$.labelEn',json_extract(excluded.data_json,'$.labelEn'),'$.declaredStatus',json_extract(excluded.data_json,'$.declaredStatus'),'$.lot',json_extract(excluded.data_json,'$.lot'),'$.workspace',json_extract(excluded.data_json,'$.workspace')),updated_at=excluded.updated_at";
    const statements=capabilities.map(c=>this.db.prepare(sql).bind('capability:'+c.id,'CAPABILITY',c.id,c.labelFr,'ACTIVE','NORMAL',JSON.stringify({labelFr:c.labelFr,labelEn:c.labelEn,declaredStatus:c.status,lot:c.lot,workspace:c.workspace,health:'UNKNOWN'}),stamp,stamp));
    if(statements.length)await this.db.batch(statements);
  }

  async recordCapabilityCheck(id:string,health:CapabilityHealth,note=''):Promise<void>{
    const h=validHealth(health),stamp=now();
    const row=await this.db.prepare("SELECT data_json FROM founder_control_items WHERE item_type='CAPABILITY' AND item_key=?").bind(id).first<{data_json:string}>();
    if(!row)throw new Error('CONTROL_CAPABILITY_NOT_FOUND');
    const data=JSON.parse(row.data_json) as Record<string,unknown>; data.health=h; data.healthNote=clean(note,1000); data.lastCheckedAt=stamp;
    await this.db.prepare("UPDATE founder_control_items SET data_json=?,updated_at=? WHERE item_type='CAPABILITY' AND item_key=?").bind(JSON.stringify(data),stamp,id).run();
  }

  async createContent(input:{key:string;title:string;status?:string;priority?:string;kind?:string;url?:string;note?:string}):Promise<ControlItem>{
    return this.createItem('CONTENT',input.key,input.title,input.status??'TODO',input.priority??'NORMAL',{kind:clean(input.kind??'ARTICLE',80),url:clean(input.url??'',500),note:clean(input.note??'',2000)});
  }
  async createIncident(input:{key:string;title:string;priority?:string;source?:string;note?:string}):Promise<ControlItem>{
    return this.createItem('INCIDENT',input.key,input.title,'OPEN',input.priority??'HIGH',{source:clean(input.source??'FOUNDER',160),note:clean(input.note??'',2000)});
  }
  private async createItem(type:'CONTENT'|'INCIDENT',keyValue:string,titleValue:string,status:string,priority:string,data:Record<string,unknown>):Promise<ControlItem>{
    const key=clean(keyValue,180),title=clean(titleValue,300); if(!key||!title)throw new Error('CONTROL_ITEM_FIELDS_REQUIRED');
    const stamp=now(),id=(type==='CONTENT'?'content:':'incident:')+crypto.randomUUID(),p=validPriority(priority);
    await this.db.prepare("INSERT INTO founder_control_items(id,item_type,item_key,title,status,priority,data_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,type,key,title,clean(status,60),p,JSON.stringify(data),stamp,stamp).run();
    return{id,type,key,title,status:clean(status,60),priority:p,data,createdAt:stamp,updatedAt:stamp};
  }
  async transition(id:string,status:string,note='',evidenceRef=''):Promise<ControlItem>{
    const row=await this.db.prepare("SELECT * FROM founder_control_items WHERE id=? AND item_type IN ('CONTENT','INCIDENT')").bind(id).first<Row>();
    if(!row)throw new Error('CONTROL_ITEM_NOT_FOUND');
    const nextStatus=clean(status,60),transitionNote=clean(note,2000),proof=clean(evidenceRef,500);
    if(['RESOLVED','CLOSED'].includes(nextStatus)&&(!transitionNote||!proof))throw new Error('RESOLUTION_EVIDENCE_REQUIRED');
    const data=JSON.parse(String(row.data_json??'{}')) as Record<string,unknown>; data.transitionNote=transitionNote; data.transitionedAt=now();if(proof)data.resolutionEvidenceRef=proof;
    const stamp=now(); await this.db.prepare("UPDATE founder_control_items SET status=?,data_json=?,updated_at=? WHERE id=?").bind(nextStatus,JSON.stringify(data),stamp,id).run();
    return{id:String(row.id),type:String(row.item_type) as 'CONTENT'|'INCIDENT',key:String(row.item_key),title:String(row.title),status:nextStatus,priority:validPriority(String(row.priority)),data,createdAt:String(row.created_at),updatedAt:stamp};
  }

  async operations(){
    // Aggregates only. No actor ids, private messages, individual balances or account rows leave this method.
    const many=async(sql:string)=> (await this.db.prepare(sql).all<Row>()).results;
    const one=async(sql:string)=> (await this.db.prepare(sql).first<Row>())??{};
    const [groups,roles,accounts,commercial,service]=await Promise.all([
      many(`SELECT json_extract(data_json,'$.kind') AS kind, json_extract(data_json,'$.status') AS state,
        COUNT(*) AS total, SUM(CASE WHEN datetime(json_extract(data_json,'$.createdAt')) >= datetime('now','-30 days') THEN 1 ELSE 0 END) AS recent
        FROM platform_records WHERE record_type='group' GROUP BY kind,state`),
      many(`SELECT json_extract(data_json,'$.status') AS state, json_extract(data_json,'$.roles') AS roles,COUNT(*) AS total
        FROM platform_records WHERE record_type='membership' GROUP BY state,roles`),
      one(`SELECT COUNT(*) AS registered,
        COUNT(CASE WHEN datetime(created_at)>=datetime('now','-30 days') THEN 1 END) AS recent,
        COUNT(CASE WHEN datetime(created_at)>=datetime('now','-60 days') AND datetime(created_at)<datetime('now','-30 days') THEN 1 END) AS prior,
        (SELECT COUNT(DISTINCT account_id) FROM auth_sessions WHERE last_seen>=unixepoch()-86400) AS seen,
        (SELECT COUNT(*) FROM platform_control_owners) AS owners,
        (SELECT COUNT(DISTINCT assignee_id) FROM platform_records WHERE record_type='membership' AND json_extract(data_json,'$.status')='active') AS linked
        FROM auth_accounts`),
      one(`WITH market AS (
        SELECT json_extract(data_json,'$.data') AS d,json_extract(data_json,'$.status') AS state
        FROM platform_records WHERE record_type='workspace_record' AND json_extract(data_json,'$.moduleId')='MARKETPLACE.CORE'
      ) SELECT
        COUNT(CASE WHEN json_extract(d,'$.marketKind')='STOCK_ITEM' AND json_extract(d,'$.ecoFee')>0 AND json_extract(d,'$.published')=1 AND state='ACTIVE' THEN 1 END) AS offers,
        COUNT(CASE WHEN json_extract(d,'$.marketKind')='MARKET_ORDER' AND json_extract(d,'$.ecoFee')>0 THEN 1 END) AS orders,
        COALESCE(SUM(CASE WHEN json_extract(d,'$.marketKind')='MARKET_ORDER' AND COALESCE(json_extract(d,'$.disputed'),0)=0 THEN json_extract(d,'$.ecoDue') END),0) AS earned,
        COALESCE(SUM(CASE WHEN json_extract(d,'$.marketKind')='MARKET_ORDER' AND json_extract(d,'$.disputed')=1 THEN json_extract(d,'$.ecoDue') END),0) AS disputed
        FROM market`),
      one(`SELECT COUNT(*) AS total,
        COUNT(CASE WHEN json_extract(data_json,'$.status') IN ('CLOSED','RESOLVED') THEN 1 END) AS resolved,
        COUNT(CASE WHEN COALESCE(json_extract(data_json,'$.status'),'OPEN') NOT IN ('CLOSED','RESOLVED') AND datetime(json_extract(data_json,'$.openedAt'))<datetime('now','-24 hours') THEN 1 END) AS delayed
        FROM platform_records WHERE record_type='case'`)
    ]);
    const memberships={active:0,inactive:0,managers:0,administrators:0,founders:0};
    for(const row of roles){
      const n=Number(row.total);
      if(row.state!=='active'){memberships.inactive+=n;continue;}
      memberships.active+=n;
      const list=JSON.parse(String(row.roles??'[]'));
      if(!Array.isArray(list))continue;
      if(hasManagerRole(list))memberships.managers+=n;
      if(list.includes('admin'))memberships.administrators+=n;
      if(list.some(r=>['founder','fondateur','fondatrice'].includes(normalizeRoleCode(r))))memberships.founders+=n;
    }
    return {generatedAt:now(),groups,memberships,accounts,commercial,service};
  }

  async snapshot(capabilities:Array<{id:string;labelFr:string;labelEn:string;status:string;lot:string;workspace:string}>):Promise<FounderControlSnapshot>{
    await this.syncCapabilities(capabilities);
    const count=async(type:string)=>Number((await this.db.prepare('SELECT COUNT(*) AS n FROM platform_records WHERE record_type=?').bind(type).first<{n:number}>())?.n??0);
    const [groups,memberships,workspaceRecords,audits,caseRows,controlRows]=await Promise.all([
      count('group'),count('membership'),count('workspace_record'),count('audit'),
      this.db.prepare("SELECT record_id,tenant_id,group_id,data_json FROM platform_records WHERE record_type='case' ORDER BY updated_at DESC LIMIT 250").all<Row>(),
      this.db.prepare('SELECT * FROM founder_control_items ORDER BY updated_at DESC LIMIT 2000').all<Row>()
    ]);
    const complaints=caseRows.results.map(r=>{const d=JSON.parse(String(r.data_json??'{}')) as Record<string,unknown>;return{id:String(r.record_id),tenantId:r.tenant_id?String(r.tenant_id):undefined,groupId:r.group_id?String(r.group_id):undefined,status:String(d.status??'OPEN'),summary:String(d.summary??''),openedAt:String(d.openedAt??''),openedBy:String(d.openedBy??'')};}).filter(x=>!['CLOSED','RESOLVED'].includes(x.status));
    const capabilitiesOut:ControlCapability[]=controlRows.results.filter(r=>r.item_type==='CAPABILITY').map(r=>{const d=JSON.parse(String(r.data_json??'{}')) as Record<string,unknown>;const health=validHealth(String(d.health??'UNKNOWN')),declaredStatus=String(d.declaredStatus??'');return{id:String(r.item_key),labelFr:String(d.labelFr??r.title),labelEn:String(d.labelEn??''),declaredStatus,lot:String(d.lot??''),workspace:String(d.workspace??''),health,healthNote:d.healthNote?String(d.healthNote):undefined,lastCheckedAt:d.lastCheckedAt?String(d.lastCheckedAt):undefined,updatedAt:String(r.updated_at),monitoringState:(health==='UNKNOWN'?'TO_CONFIGURE':'ACTIVE') as 'TO_CONFIGURE'|'ACTIVE',codeStage:(['FOUNDATION_ACTIVE','STRUCTURAL_V1'].includes(declaredStatus)?'IMPLEMENTED':'SPECIFIED') as 'SPECIFIED'|'IMPLEMENTED',deploymentStage:'UNKNOWN' as const,fieldStage:'NOT_VERIFIED' as const};}).sort((a,b)=>a.id.localeCompare(b.id));
    const items=(type:'CONTENT'|'INCIDENT'):ControlItem[]=>controlRows.results.filter(r=>r.item_type===type).map(r=>({id:String(r.id),type,key:String(r.item_key),title:String(r.title),status:String(r.status),priority:validPriority(String(r.priority)),data:JSON.parse(String(r.data_json??'{}')),createdAt:String(r.created_at),updatedAt:String(r.updated_at)}));
    return{generatedAt:now(),platform:{groups,memberships,workspaceRecords,openComplaints:complaints.length,audits},capabilities:capabilitiesOut,content:items('CONTENT'),incidents:items('INCIDENT'),complaints,supervisionRule:'CATALOG_AUTO_REGISTER'};
  }
}
