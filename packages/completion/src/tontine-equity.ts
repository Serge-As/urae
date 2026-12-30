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
  if(data.equityCalls==null){
    if(data.equityParts!=null||data.equityUnit!=null)throw Error('TONTINE_CALENDAR_LENGTH');
    return null;
  }
  const calls=typeof data.equityCalls==='string'?JSON.parse(data.equityCalls):data.equityCalls;
  const plan=tontineEquity({unit:Number(data.equityUnit),parts:Number(data.equityParts),rounds:Number(data.rounds),capacity:Number(data.potsPerRound),calls});
  if(plan.due!==data.nominalPotAmount)throw Error('TONTINE_PRINCIPAL_MISMATCH');
  return plan;
}
export function verifyFunding(data:Record<string,unknown>,round:number,scheduled:number[],complete=true){
  const plan=readCalendar(data);
  if(!plan)return;
  if(complete&&scheduled.length!==Number(data.equityParts))throw Error('TONTINE_PARTS_INCOMPLETE');
  if(!Number.isSafeInteger(round)||round<1||round>plan.schedule.length)throw Error('TONTINE_ROUND_OUT_OF_RANGE');
  const byRound=Array<number>(plan.schedule.length+1).fill(0);
  for(const n of scheduled){
    if(n===0)continue;
    if(!Number.isSafeInteger(n)||n<1||n>plan.schedule.length)throw Error('TONTINE_ROUND_OUT_OF_RANGE');
    byRound[n]=(byRound[n]??0)+1;
    if((byRound[n]??0)>Number(data.potsPerRound))throw Error('TONTINE_ROUND_CAPACITY_EXCEEDED');
  }
  let available=0;
  for(const step of plan.schedule){
    available+=step.pots-(byRound[step.round]??0);
    if(available<0)throw Error('TONTINE_ROUND_UNFUNDED');
  }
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

/** Proposals only. No dates, calls or fees are imposed on a group. */
export function compareCalendars(unit:number,parts:number,rounds:number){
  exact(unit);exact(parts);exact(rounds);
  if(rounds>10000)throw Error('TONTINE_CALENDAR_LENGTH');
  const plans:{key:string;calls:number[];capacity:number;result:ReturnType<typeof tontineEquity>}[]=[];
  const add=(key:string,calls:number[])=>{
    if(plans.some(x=>x.calls.every((v,i)=>v===calls[i])))return;
    const result=tontineEquity({unit,parts,rounds,capacity:parts,calls});
    const capacity=Math.max(...result.schedule.map(x=>x.pots));
    plans.push({key,calls,capacity,result});
  };
  add('simple',Array(rounds).fill(1));
  const even=Array.from({length:rounds},(_,i)=>Math.floor((i+1)*parts/rounds)-Math.floor(i*parts/rounds));
  add('spread',even);
  if(parts<rounds)add('pause',Array.from({length:rounds},(_,i)=>Number(i<parts)));
  if(parts>rounds){
    if(parts===12&&rounds===10)for(const first of [5,6,7,9]){const calls=Array(10).fill(1);calls[first-1]=2;calls[9]=2;add('double',calls);}
    const last=Array(rounds).fill(1);last[rounds-1]+=parts-rounds;add('last',last);
  }
  return plans;
}
