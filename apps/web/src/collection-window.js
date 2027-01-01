import {collectionHistory,validateCollectionWindow,collectionMonthEnd,collectionDay,collectionAdvice} from '../../../packages/rubrics/src/collection-window.js';

export function describeWindow(w,t,fmt){
 return [w.reference,w.start+(w.end?' → '+w.end:''),w.stop?t('Suspendue','Paused'):'',
  w.minimum?fmt(w.minimum)+(w.frequency==='MEETING'?t(' par séance',' per meeting'):t(' par mois avec séance',' per month with meetings')):'',
  w.total?t('Objectif individuel ','Individual target ')+fmt(w.total):'',
  w.byMeeting?t('Échéance à la séance ','Due at meeting ')+w.byMeeting:w.deadline,t('Priorité ','Priority ')+w.priority].filter(Boolean).join(' · ');
}
export function openWindow(ctx,r,{tools,fmt,el,franc}){
 const {app,tx:t}=ctx;
 if(!ctx.manage()||app.activeGroup()!==r.groupId)throw Error('FORBIDDEN_SCOPE');
 const {field,btn,valid,body,feedback,leave}=tools(ctx,r.name+' · '+t('Règlement des cotisations','Contribution rules'));
 const history=collectionHistory(r.operatingModel),last=history.at(-1);
 if(last){
   const previous=el('details');previous.append(el('summary',t('Décisions enregistrées','Saved decisions')));
   for(const w of history.slice().reverse())previous.append(el('p',describeWindow(w,t,fmt)));
   body.append(previous);
 }
 const box=el('div',undefined,'flow-grid'),example=el('div',undefined,'flow-box');
 body.append(el('p',t('Le minimum et la date limite sont indépendants. Une nouvelle période repart des versements reçus à partir de sa date d’effet. Aucune dette ni retenue automatique.','Minimum and deadline are independent. Each new period counts payments from its effective date. No automatic debt or withholding.')),box);
 const start=field(box,t('Début de la période','First day'),'ruleStart','date',collectionDay(new Date().toISOString()));
 const end=field(box,t('Fin de période, facultative','Last day, optional'),'ruleEnd','date');
 const minimum=field(box,t('Minimum individuel en F','Minimum per member in XAF'),'ruleMinimum','number',last?.minimum??'');
 const frequency=field(box,t('Période du minimum','Minimum period'),'ruleFrequency',[['MEETING',ctx.term('meeting',t('Séance','Meeting'))],['MONTH',t('Mois avec séance','Month with a meeting')]],last?.frequency);
 const target=field(box,t('Objectif total individuel en F','Individual target in XAF'),'ruleTotal','number',last?.total??'');
 const kind=field(box,t('Échéance du solde','Balance due'),'ruleType',[['NONE',t('Sans échéance','No deadline')],['DATE',t('Date précise','Specific date')],['MONTH_END',t('Fin du mois choisi dans la période','End of a month in this period')],['MEETING',t('Numéro de séance dans la période','Meeting number in the period')]]);
 const deadline=field(box,t('Date de règlement','Due date'),'ruleDeadline','date');
 const month=field(box,t('Numéro du mois, le premier mois compte pour 1','Month number, starting at 1'),'ruleMonth','number');
 const nth=field(box,t('Séance de règlement','Payment meeting'),'ruleNth','number');
 const rank=field(box,t('Priorité parmi les cotisations, 1 à 99','Priority among contributions, 1 to 99'),'ruleRank','number',last?.priority??1);
 const ref=field(box,t('Référence du règlement ou de la décision','Rule or decision reference'),'ruleRef');ref.maxLength=180;
 const carry=field(box,t('Cumuler les minimums et déduire les avances','Accumulate minimums and subtract advances'),'ruleCarry','checkbox',last?.carry??false);
 const stop=field(box,t('Suspendre ces suggestions à la date d’effet','Pause suggestions from this date'),'ruleStop','checkbox');
 const change=()=>{month.parentElement.hidden=kind.value!=='MONTH_END';nth.parentElement.hidden=kind.value!=='MEETING';deadline.parentElement.hidden=kind.value!=='DATE';example.hidden=true;feedback.textContent=''};
 box.oninput=change;box.onchange=change;change();
 const id=crypto.randomUUID();
 const read=()=>validateCollectionWindow({id,revision:r.version,start:start.value,end:end.value,priority:franc(rank.value,1,99),frequency:frequency.value,carry:carry.checked,
   stop:stop.checked,minimum:stop.checked?0:franc(minimum.value||0),total:stop.checked?0:franc(target.value||0),
   deadline:!stop.checked&&kind.value==='DATE'?deadline.value:!stop.checked&&kind.value==='MONTH_END'?collectionMonthEnd(start.value,franc(month.value,1,1200)):'',byMeeting:!stop.checked&&kind.value==='MEETING'?franc(nth.value,1,10000):0,reference:ref.value.trim()});
 let reviewed;
 const done=btn(t('Confirmer la règle du groupe','Confirm group rule'),async()=>{
   if(!ctx.manage()||!valid()||JSON.stringify(reviewed)!==JSON.stringify(read()))throw Error('CONFLICT');
   const model=r.operatingModel??{ruleRealityStatus:'UNKNOWN',targetMode:'OPEN',mandatoryForAbsentees:'RULE_BASED',shortfallHandling:'LEAVE_SHORT',payoutMode:'COLLECTED_ONLY',immediateFullPayout:false};
   const result=await app.updateRubricOperatingModel(r.id,{...model,custom:{...model.custom,collectionWindows:history.concat(reviewed)}});
   if(!valid())return;
   leave();await ctx.refreshRules(result);
 },true);
 body.append(btn(t('Vérifier la période','Review period'),()=>{
    if(start.value<(last?.start??'')||!stop.checked&&kind.value==='DATE'&&!deadline.value)throw Error('INVALID_COLLECTION_WINDOW');
    reviewed=read();example.replaceChildren(el('strong',describeWindow(reviewed,t,fmt)),el('p',t('Les exceptions approuvées et les montants en cours de confirmation suspendent la proposition. Les séances annulées sont exclues.','Approved exceptions and unconfirmed amounts suspend the suggestion. Cancelled meetings are excluded.')),done);
    example.hidden=false;example.scrollIntoView({block:'nearest'});
 },true),example);
}

export function advise({r,ordered,member,meetingId,exceptions,readCell}){
 const history=collectionHistory(r.operatingModel);
 const current=ordered.find(m=>m.id===meetingId);
 if(!current||!history.length)return null;
 const joined=collectionDay(member.historicalJoinedAt||member.joinedAt||'');
 const entries=ordered.map(m=>{
   const c=readCell(r.id,m.id);
   return {id:m.id,day:collectionDay(m.scheduledAt??m.openedAt),paid:c.current,pending:c.pending};
 }).filter(m=>!joined||!m.day||m.day>=joined||m.id===meetingId);
 return collectionAdvice(history,entries,member.id,meetingId,exceptions?.filter(x=>x.data?.rubricId===r.id)??null);
}
