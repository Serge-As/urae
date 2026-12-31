// Local, deterministic projection. Only the supplied arithmetic functions are called.
// Debts, rights and distributions are distinct from movements of cash.
const integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>{
 if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('NUMBER');return n;
};
const add=(a,b)=>integer(a+b,Number.MIN_SAFE_INTEGER);
const sum=values=>values.reduce(add,0);
export const planTypes=['CONTRIBUTION','SAVINGS','TONTINE','REPAYMENT'];
export function contributionPlan(rows,member){
 const byRubric=new Map();
 for(const r of rows){
   if(!r.include||r.member!==member||!planTypes.includes(r.kind)||!r.rubric||r.period!==1)continue;
   byRubric.set(r.rubric,add(byRubric.get(r.rubric)||0,integer(r.amount,1)));
 }
 const entries=[...byRubric].map(([rubricId,amount])=>({rubricId,amount}));
 return {entries,total:sum(entries.map(x=>x.amount))};
}
export function projectScenario({cash=null,people,rows,distribution=null},math){
 let balance=cash===null?null:integer(cash),income=0,expense=0,earning=0,period=1;
 const positions=new Map(),events=[],loans=[],alerts=[],funds=new Map();
 const deposit=(p,amount,session,weight)=>p.deposits.push({memberId:p.id,id:'d'+p.deposits.length+'-'+p.id,amount,session,weight});
 for(const x of people){
   if(!x.id||positions.has(x.id))throw Error('MEMBER');
   const p={id:x.id,savings:integer(x.savings??0),debt:integer(x.debt??0),paid:0,received:0,rights:0,contributions:0,arrears:0,
     principal:integer(x.principal??0),interest:integer(x.interest??0),deposits:[],tontines:new Map(),goods:new Map()};
   if(p.savings)deposit(p,p.savings,1,1);
   positions.set(p.id,p);
 }
 const ordered=rows.map((r,i)=>({...r,i})).filter(r=>r.include).sort((a,b)=>a.period-b.period||a.i-b.i);
 for(const r of ordered){
   const p=positions.get(r.member);
   if(!p)throw Error('MEMBER');
   const n=r.kind==='ACCRUE'?0:integer(r.amount,1),s=integer(r.period,1,1200);
   period=Math.max(period,s);
   let delta=0,allocation,reason='',due=0;
   switch(r.kind){
    case 'CONTRIBUTION':p.contributions=add(p.contributions,n);delta=n;break;
    case 'SAVINGS':p.savings=add(p.savings,n);deposit(p,n,s,integer(r.weight??1,1,100000));delta=n;break;
    case 'WITHDRAW':
      if(p.savings<n){reason='SAVINGS';break}
      p.savings-=n;delta=-n;
      for(let left=n,i=0;left&&i<p.deposits.length;i++){
        const d=p.deposits[i],take=Math.min(left,d.amount);d.amount-=take;left-=take;
      }
      break;
    case 'LOAN':p.principal=add(p.principal,n);delta=-n;loans.push(s);break;
    case 'ACCRUE':case 'REPAYMENT':{
      const rate=integer(r.rate??0,0,10000);
      if(!Number.isSafeInteger(rate*p.principal))throw Error('NUMBER');
      if(r.kind==='ACCRUE'&&(!p.principal||!rate)){reason='PRINCIPAL';break}
      due=add(add(p.principal,p.interest),Math.round(rate*p.principal/10000));
      if(n>due){reason='REPAYMENT';break}
      allocation=math.applyLoanPayment({principalOutstanding:p.principal,unpaidInterest:p.interest,
        rateBasisPointsPerPeriod:rate,paymentAmount:n,priority:r.priority||'CAPITAL_FIRST'});
      p.principal=allocation.remainingPrincipal;p.interest=allocation.unpaidInterestAfter;
      earning=add(earning,allocation.interestPaid);delta=n;break;
    }
    case 'DEBT':case 'FINE':p.debt=add(p.debt,n);break;
    case 'SETTLE':
      due=p.debt;if(n>due){reason='DEBT';break}p.debt-=n;delta=n;break;
    case 'TONTINE':case 'POT':case 'FEE':case 'PRIOR_PAID':case 'PRIOR_POT':{
      if(!r.rubric)throw Error('RUBRIC');
      const a=p.tontines.get(r.rubric)??{paid:0,gross:0,fees:0};
      if(['TONTINE','PRIOR_PAID'].includes(r.kind)){a.paid=add(a.paid,n);if(r.kind==='TONTINE')delta=n}
      if(['POT','PRIOR_POT'].includes(r.kind)){a.gross=add(a.gross,n);if(r.kind==='POT')delta=-n}
      if(r.kind==='FEE'){a.fees=add(a.fees,n);delta=n}
      p.tontines.set(r.rubric,a);break;
    }
    case 'KIND_IN':case 'KIND_OUT':{
      if(!r.rubric||!r.unit?.trim())throw Error('RUBRIC');
      const k=JSON.stringify([r.rubric,r.unit.trim().toLowerCase()]);
      const a=p.goods.get(k)??{rubric:r.rubric,unit:r.unit.trim(),delivered:0,received:0,paid:0,gross:0};
      const qty=integer(r.quantity,1),value=integer(n*qty);
      if(r.kind==='KIND_IN'){a.delivered=add(a.delivered,qty);a.paid=add(a.paid,value)}
      else{a.received=add(a.received,qty);a.gross=add(a.gross,value)}
      a.difference=a.paid-a.gross;p.goods.set(k,a);break;
    }
    case 'ASSISTANCE':case 'EXPENSE':delta=-n;break;
    case 'OTHER_IN':delta=n;break;
    default:throw Error('OPERATION');
   }
   const before=balance;
   if(delta>0)income=add(income,delta);
   if(delta<0)expense=add(expense,-delta);
   if(!['EXPENSE','OTHER_IN'].includes(r.kind)){
     if(delta>0)p.paid=add(p.paid,delta);else p.received=add(p.received,-delta);
   }
   if(balance!==null)balance=add(balance,delta);
   if(balance!==null&&balance<0&&delta<0)alerts.push({i:r.i,reason:'CASH',due:-balance});
   if(reason)alerts.push({i:r.i,reason,due});
   events.push({i:r.i,period:s,member:r.member,before,after:balance,delta,allocation,reason,due,principal:p.principal,interest:p.interest,debt:p.debt,savings:p.savings});
 }
 const list=[...positions.values()];
 for(const p of list){
    p.cycles=new Map();
    for(const [rubric,t] of p.tontines)p.cycles.set(rubric,t.paid-t.gross);
    for(const item of p.goods.values())p.cycles.set(item.rubric,add(p.cycles.get(item.rubric)||0,item.difference));
    p.remaining=sum([p.principal,p.interest,p.debt]);
    for(const [rubric,a] of p.tontines){
      a.difference=a.paid-a.gross;a.net=a.gross-a.fees;
      const f=funds.get(rubric)??{paid:0,gross:0,fees:0};
      for(const key of ['paid','gross','fees'])f[key]=add(f[key],a[key]);
      funds.set(rubric,f);
    }
 }
 let reserve=0,pool=0,distributed=0,undistributed=0;
 if(distribution){
   const total=integer(distribution.total),share=integer(distribution.share,0,10000),through=integer(distribution.through??period,1,1200);
   const split=math.splitInterestPool(total,[{key:'savers',basisPoints:share},{key:'reserve',basisPoints:10000-share}]);
   pool=split[0].amount;reserve=split[1].amount;
   const deposits=math.eligibleSavingsDeposits(list.flatMap(p=>p.deposits.filter(d=>d.amount)),
     distribution.gate?'LOAN_SESSION_GATE':'ALL_DEPOSITS',loans,through);
   if(pool&&deposits.length){
      const coefficients=Object.create(null);
      const weighted=deposits.map(d=>{
        coefficients[d.id]=distribution.method==='TIME'?through-d.session+1:distribution.method==='CUSTOM'?d.weight:1;
        return {...d,periodKey:d.id};
      });
      const split=math.allocateSavingsYield({interestPool:pool,deposits:weighted,coefficients});
      for(const entry of split.members)positions.get(entry.memberId).rights=entry.interest;
      distributed=split.distributedInterest;
   }
   undistributed=pool-distributed;
   if(undistributed)alerts.push({reason:'ELIGIBILITY',due:undistributed});
 }
 for(const p of list)p.envelope=add(p.savings,p.rights);
 const envelopes=sum(list.map(p=>p.envelope));
 return {cash,balance,income,expense,earning,positions,funds,events,alerts,reserve,pool,distributed,undistributed,envelopes,
   closingAfterPayout:balance===null?null:add(balance,-envelopes)};
}
export function calendarFile(date,minutes,id){
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 if(!Number.isFinite(date.getTime())||!minutes.length||minutes.length>8)throw Error('DATE');
 const alarms=[...new Set(minutes)].sort((a,b)=>b-a).flatMap(m=>['BEGIN:VALARM','ACTION:DISPLAY',
   'DESCRIPTION:Eco - confirmer ma preparation','TRIGGER:-PT'+integer(m,0,525600)+'M','END:VALARM']);
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Eco-System//Seances//FR','BEGIN:VEVENT','UID:'+String(id).replace(/[^a-z0-9-]/gi,'')+'@eco',
   'DTSTAMP:'+stamp(new Date()),'DTSTART:'+stamp(date),'DURATION:PT30M','SUMMARY:Eco - confirmer ma participation','CLASS:PRIVATE',...alarms,
   'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
