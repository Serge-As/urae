import type {FinancialWorkStorage} from './financial-work.js';

type Address={meetingId:string;membershipId:string;rubricId:string};
type Priority=Address&{actorId:string;started:number;expires:number;writing:boolean};
const bucket='cell-priorities-v1';
export function addressOf(value:Record<string,unknown>):Address|null{
  const {meetingId,membershipId,rubricId}=value;
  if([meetingId,membershipId,rubricId].some(x=>typeof x!=='string'||!x.trim()||x.length>200))return null;
  return {meetingId,membershipId,rubricId} as Address;
}
const same=(a:Address,b:Address)=>a.meetingId===b.meetingId&&a.membershipId===b.membershipId&&a.rubricId===b.rubricId;

// Invoked within GroupLiveHub.serial. One group-scoped, bounded record survives hibernation.
// The actor comes from the authenticated socket. Neither amounts nor device clocks are accepted.
export class CellPriorities{
  private rows?:Priority[];
  constructor(private store:FinancialWorkStorage,private clock:()=>number=Date.now){}
  async current(){
    const now=this.clock();
    this.rows=(this.rows??await this.store.get<Priority[]>(bucket)??[]).filter(r=>r.expires>now);
    return this.rows;
  }
  async allows(cell:Address,actorId:string){
    return !(await this.current()).some(r=>same(cell,r)&&r.actorId!==actorId);
  }
  async signal(cell:Address,actorId:string,type:string){
    const rows=await this.current(),now=this.clock();
    let row=rows.find(r=>same(cell,r));
    const writing=type==='TYPING',clear=type==='FINANCIAL_DRAFT_CLEAR';
    if(row&&row.actorId!==actorId)return {row,denied:true};
    if(clear){
      if(!row)return null;
      const remaining=rows.filter(r=>r!==row);
      await this.store.put(bucket,remaining);this.rows=remaining;
      return {row:{...row,expires:now},denied:false};
    }
    if(row&&!writing)return {row,denied:false};
    if(!row&&rows.length>=256)throw Error('CELL_PRIORITY_LIMIT');
    const started=row?.started??now;
    const next={...cell,actorId,started,writing,expires:Math.min(started+20_000,now+12_000)};
    const updated=[...rows.filter(r=>r!==row),next];
    await this.store.put(bucket,updated);this.rows=updated;
    return {row:next,denied:false};
  }
}
