// Rules belong to a group and a category, never to a product-wide calendar.
// Amounts in this projection are suggestions. They cannot create arrears.
export type CollectionWindow={
  id:string;revision:number;start:string;end:string;reference:string;minimum:number;
  frequency:'MEETING'|'MONTH';total:number;deadline:string;byMeeting:number;priority:number;
  carry:boolean;stop:boolean;
};
const date=(v:string)=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const number=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
// The month containing the effective date counts as month 1, independently of meeting frequency.
export function collectionMonthEnd(start:string,nth:number){
 if(!date(start)||!number(nth,1200)||!nth)throw Error('INVALID_COLLECTION_WINDOW');
 const limit=new Date(start);
 limit.setUTCMonth(limit.getUTCMonth()+nth,0);
 const day=limit.toISOString().slice(0,10);
 if(!date(day))throw Error('INVALID_COLLECTION_WINDOW');
 return day;
}
export function validateCollectionWindow(r:CollectionWindow){
 if(!r||typeof r!=='object'||typeof r.id!=='string'||!/^[\w-]{1,90}$/.test(r.id)||!number(r.revision)
   ||typeof r.reference!=='string'||r.reference.trim().length<3||r.reference.length>180||!date(r.start)
   ||r.end!==''&&(!date(r.end)||r.end<r.start)||!['MEETING','MONTH'].includes(r.frequency)
   ||typeof r.stop!=='boolean'||typeof r.carry!=='boolean'||!number(r.minimum)||!number(r.total)||!number(r.byMeeting,10000)||!number(r.priority,99)||!r.priority
   ||!r.stop&&r.minimum===0&&r.total===0||r.total>0&&r.minimum>r.total
   ||r.deadline!==''&&(!r.total||!date(r.deadline)||r.deadline<r.start||r.end!==''&&r.deadline>r.end)
   ||r.byMeeting&&(!r.total||r.deadline!==''))throw Error('INVALID_COLLECTION_WINDOW');
 return r;
}
export function collectionHistory(model:any):CollectionWindow[]{
 const history=model?.custom?.collectionWindows;
 return Array.isArray(history)?history:[];
}
export function collectionDay(iso:string){
 const at=Date.parse(iso);return Number.isFinite(at)?new Date(at+3600000).toISOString().slice(0,10):'';
}
type Entry={id:string;day:string;paid:number;pending?:boolean};
type Exception={data?:Record<string,unknown>};
export function collectionAdvice(history:CollectionWindow[],entries:Entry[],membershipId:string,meetingId:string,exceptions:Exception[]|null){
 const meeting=entries.find(x=>x.id===meetingId);
 if(!meeting||!meeting.day)return null;
 const w=history.filter(x=>x.start<=meeting.day).at(-1);
 if(!w||w.stop||w.end&&meeting.day>w.end)return null;
 const period=entries.slice(0,entries.indexOf(meeting)+1).filter(x=>x.day>=w.start&&x.day<=meeting.day);
 const review={state:'REVIEW',priority:w.priority,amount:0,reference:w.reference};
 if(!exceptions||period.some(x=>x.pending||!number(x.paid)))return review;
 if(exceptions.some(record=>{
   const e=record.data;
   if(!e||e.exceptionState!=='APPROVED')return false;
   const start=e.validFrom?collectionDay(String(e.validFrom)):'',end=e.validUntil?collectionDay(String(e.validUntil)):'';
   return period.some(x=>(!start||start<=x.day)&&(!end||end>=x.day)&&
     (e.scope==='GROUP'||e.scope==='MEMBERSHIP'&&e.targetRef===membershipId||e.scope==='MEETING'&&e.targetRef===x.id));
 }))return review;
 const key=(x:Entry)=>w.frequency==='MONTH'?x.day.slice(0,7):x.id;
 const n=new Set(period.map(key)).size,final=Boolean(w.deadline&&meeting.day>=w.deadline||w.byMeeting&&period.length>=w.byMeeting);
 const paid=period.reduce((s,x)=>s+x.paid,0);
 const current=period.filter(x=>key(x)===key(meeting)).reduce((s,x)=>s+x.paid,0);
 const target=w.total?Math.max(0,w.total-paid):Number.MAX_SAFE_INTEGER;
 const minimum=w.carry?Math.max(0,n*w.minimum-paid):Math.max(0,w.minimum-current);
 if(!number(paid)||!number(minimum))return review;
 return {state:final?'FINAL':'PERIOD',amount:final?target:Math.min(minimum,target),priority:w.priority,reference:w.reference,
   balance:w.total?target:null,paid,current,minimum:w.minimum,deadline:w.deadline,byMeeting:w.byMeeting,number:period.length};
}
