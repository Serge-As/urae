type Plan={unit:number;parts:number;rounds:number;calls:number[];capacity:number};
const exact=(n:number,min=1)=>{if(!Number.isSafeInteger(n)||n<min)throw Error('TONTINE_INVALID_INTEGER');return n;};
export function tontineEquity({unit,parts,rounds,calls,capacity}:Plan){
  [unit,parts,rounds,capacity].forEach(x=>exact(x));
  if(!Array.isArray(calls)||calls.length!==rounds||rounds>10000)throw Error('TONTINE_CALENDAR_LENGTH');
  const totalUnits=exact(calls.reduce((sum,n)=>exact(sum+exact(n,0),0),0));
  const due=exact(totalUnits*unit),principal=exact(due*parts);
  let reserve=0,served=0;
  const schedule=calls.map((n,index)=>{
    const payment=exact(unit*n,0),collected=exact(payment*parts,0);
    reserve=exact(reserve+collected,0);
    const pots=Math.min(capacity,parts-served,Math.floor(reserve/due));
    served+=pots;reserve-=pots*due;
    return {round:index+1,payment,collected,pots,reserve};
  });
  if(reserve!==0||served!==parts)throw Error('TONTINE_ROUND_CAPACITY_EXCEEDED');
  return {due,principal,totalUnits,schedule};
}
export function readCalendar(data:Record<string,unknown>){
  if(data.equityCalls==null)return null;
  const calls=typeof data.equityCalls==='string'?JSON.parse(data.equityCalls):data.equityCalls;
  const plan=tontineEquity({unit:Number(data.equityUnit),parts:Number(data.equityParts),rounds:Number(data.rounds),capacity:Number(data.potsPerRound),calls});
  if(plan.due!==data.nominalPotAmount)throw Error('TONTINE_PRINCIPAL_MISMATCH');
  return plan;
}
export function verifyPot(data:Record<string,unknown>,amount:number,currency:string){
  const due=readCalendar(data)?.due??Number(data.nominalPotAmount);
  if(!Number.isSafeInteger(due)||due<=0)throw Error('TONTINE_CONTRACT_REQUIRED');
  if(currency!==String(data.currency??'XAF')||amount!==due)throw Error('TONTINE_PRINCIPAL_MISMATCH');
}
export function reconcileParticipants(owners:string[],due:number,contributions:{membershipId:string;netAmount:number}[],paid:{membershipId:string;amount:number}[]){
  exact(due);
  const rows=new Map<string,{membershipId:string;due:number;paid:number;received:number}>();
  const get=(id:string)=>{
    if(!id)throw Error('TONTINE_MEMBER_REQUIRED');
    if(!rows.has(id))rows.set(id,{membershipId:id,due:0,paid:0,received:0});
    return rows.get(id)!;
  };
  for(const id of owners){const r=get(id);r.due=exact(r.due+due);}
  for(const c of contributions){const r=get(c.membershipId);r.paid=exact(r.paid+exact(c.netAmount,0),0);}
  for(const p of paid){const r=get(p.membershipId);r.received=exact(r.received+exact(p.amount));}
  const balances=[...rows.values()].map(r=>({...r,remaining:r.due-r.paid,unserved:r.due-r.received}));
  return {balances,balanced:owners.length>0&&balances.every(r=>!r.remaining&&!r.unserved)};
}
