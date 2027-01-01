import {ecoOffer} from './eco-offer.js';

// One allocation is an indivisible set of new lots. Additional points can
// join the same campaign without reissuing the original lots.
export const regionalCapitals=['Bafoussam','Bamenda','Bertoua','Buea','Douala','Ebolowa','Garoua','Maroua','Ngaoundéré','Yaoundé'];
export const localityKey=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().replace(/[\s'’.-]+/g,' ').toLowerCase();
type Site={city:string;point:string;quantity:number};
export type SalePlan={
  code:string;label:string;unit:string;reference:number;discount:number;unitCost:number;minimumMargin:number;
  budget:number;from:string;until:string;national:boolean;sites:Site[];
};
const validText=(s:string,length=92)=>typeof s==='string'&&s.trim().length>0&&s.length<=length&&!/[\0-\x1f\x7f]/.test(s);
const amount=(v:number,min=0)=>{if(!Number.isSafeInteger(v)||v<min)throw Error('PROMOTION_AMOUNT');return v};
const iso=(s:string)=>{if(s==='')return '';if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{3})?)?(Z|[+-]\d\d:\d\d)$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s.slice(0,10)).toISOString().slice(0,10)!==s.slice(0,10))throw Error('PROMOTION_PERIOD');return new Date(s).toISOString()};
export function priceSites(p:SalePlan){
 if(!p||!validText(p.code,32)||!/^[A-Za-z0-9_-]{2,32}$/.test(p.code)||!validText(p.label)||!validText(p.unit,36)||typeof p.national!=='boolean')throw Error('PROMOTION_FIELDS');
 if(!Array.isArray(p.sites)||p.sites.length<1||p.sites.length>30)throw Error('PROMOTION_SITES');
 const keys=new Set<string>(),cities=new Set<string>();
 const sites=p.sites.map(s=>{
   if(!s||!validText(s.city,68)||!validText(s.point,92))throw Error('PROMOTION_SITES');
   const city=s.city.trim(),point=s.point.trim(),key=JSON.stringify([localityKey(city),localityKey(point)]);
   if(keys.has(key))throw Error('PROMOTION_DUPLICATE_SITE');
   keys.add(key);cities.add(localityKey(city));return {city,point,key,quantity:amount(s.quantity,1)};
 }).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
 if(p.national&&regionalCapitals.some(city=>!cities.has(localityKey(city))))throw Error('PROMOTION_COVERAGE');
 const from=iso(p.from),until=iso(p.until);
 if(until&&from&&from>=until)throw Error('PROMOTION_PERIOD');
 const price=ecoOffer(p.reference,p.discount),volume=amount(sites.reduce((n,s)=>n+s.quantity,0),1);
 const margin=price.sellerNet-amount(p.unitCost);
 if(margin<amount(p.minimumMargin))throw Error('PROMOTION_MARGIN');
 const referenceTotal=amount(volume*p.reference),eco=amount(volume*price.ecoFee);
 const reduction=amount(referenceTotal-volume*price.sellerNet);
 if(reduction>amount(p.budget))throw Error('PROMOTION_BUDGET');
 return {code:p.code.toUpperCase(),label:p.label.trim(),unit:p.unit.trim(),price,from,until,sites,volume,margin,
   referenceTotal,eco,reduction,saving:reduction-eco,seller:volume*price.sellerNet,customers:volume*price.unitPrice};
}
type Row={id:string;title:string;data:Record<string,unknown>};
const empty=()=>({allocated:0,stock:0,reserved:0,available:0,quarantine:0,issued:0,open:0,fulfilled:0,disputed:0,delivered:0,returned:0,cancelled:0,net:0,customer:0,seller:0,eco:0,saving:0,held:0,budget:0});
export function promotionReport(stocks:Row[],orders:Row[],code:string,at=Date.now()){
 const items=new Map<string,Row[]>();
 for(const o of orders){
   const id=String(o.data.stockItemId);if(!items.has(id))items.set(id,[]);items.get(id)!.push(o);
 }
 const covered=new Set<string>(),totals=empty(),sites=[];
 for(const item of stocks){
   const d=item.data;
   if(!code||d.promotionCode!==code||d.marketKind!=='STOCK_ITEM')continue;
   const x=empty(),city=String(d.promotionCity),point=String(d.promotionPoint);
   covered.add(localityKey(city));
   const terms=ecoOffer(Number(d.referencePrice),Number(d.sellerDiscount),String(d.currency));
   x.allocated=amount(Number(d.promotionLimit));x.stock=amount(Number(d.quantity));x.reserved=amount(Number(d.reserved));
   x.quarantine=amount(Number(d.quarantine??0));x.budget=amount(x.allocated*(terms.referencePrice-terms.sellerNet));
   for(const o of items.get(item.id)??[]){
     const v=o.data;if(v.marketKind!=='MARKET_ORDER')continue;
     const q=amount(Number(v.quantity)),del=amount(Number(v.deliveredQuantity??0)),back=amount(Number(v.returnedQuantity??0)),cancel=amount(Number(v.cancelledQuantity??0));
     const n=amount(del-back),remaining=amount(q-del-cancel);
     if(v.promotionCode!==code||Number(v.unitPrice)!==terms.unitPrice||Number(v.ecoDue)!==terms.ecoFee*n||Number(v.sellerDue)!==terms.sellerNet*n)throw Error('PROMOTION_RECONCILIATION');
     x.issued++;if(remaining)x.open++;if(!remaining&&n)x.fulfilled++;
     x.delivered+=del;x.returned+=back;x.cancelled+=cancel;x.net+=n;
     if(v.disputed){x.disputed++;x.held+=n*terms.unitPrice;continue;}
     x.customer+=n*terms.unitPrice;x.seller+=n*terms.sellerNet;x.eco+=n*terms.ecoFee;
     x.saving+=n*(terms.referencePrice-terms.unitPrice);
   }
   if(x.net+x.reserved>x.allocated||x.net!==Number(d.promotionServed??0)||x.seller+x.eco!==x.customer)throw Error('PROMOTION_RECONCILIATION');
   const state=!d.published?'PAUSED':d.availableUntil&&Date.parse(String(d.availableUntil))<=at?'ENDED':d.availableAt&&Date.parse(String(d.availableAt))>at?'PLANNED':'ACTIVE';
   x.available=state==='ACTIVE'?amount(Math.min(x.allocated-x.net-x.reserved,x.stock-x.reserved-x.quarantine)):0;
   for(const k of Object.keys(totals) as (keyof typeof totals)[])totals[k]=amount(totals[k]+x[k]);
   sites.push({id:item.id,city,point,state,label:item.title,...x});
 }
 return {code,sites,totals,capitals:regionalCapitals.filter(city=>covered.has(localityKey(city))).length};
}
