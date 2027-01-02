import {scenarioDocument,downloadScenario,printScenario} from './scenario-documents.js';
import {projectScenario,contributionPlan,calendarFile,planTypes} from './scenario-engine.js';

export function openScenario(ctx,{tools,fmt,el,franc,resume}){
 const {tx:t,app}=ctx,g=ctx.group(),actor=app.currentActor(),manage=ctx.manage();
 const active=ctx.members().filter(m=>m.status==='active'&&(manage||m.userId===actor));
 if(!g||!active.length||active.some(m=>m.groupId!==g.id))throw Error('MEMBER');
 const me=active.find(m=>m.userId===actor),person=id=>active.find(m=>m.id===id);
 const {body,btn,field,feedback,valid,leave,d}=tools(ctx,t('Simuler ma séance','Meeting planner'));
 d.classList.add('eco-planner');
 const moment=ctx.term('meeting',t('Séance','Meeting')),rubricWord=ctx.term('rubric',t('Rubrique','Category'));
 const all=ctx.rubrics(),rubric=id=>all.find(r=>r.id===id);
 const meetings=ctx.meetings().slice().sort((a,b)=>String(b.scheduledAt||b.openedAt).localeCompare(String(a.scheduledAt||a.openedAt)));
 const groupLabel=el('strong',g.name+' · '+(manage?t('Gestionnaire','Manager'):t('Membre','Member')));
 const banner=el('p',t('Prévision privée en francs CFA. Aucun débit, reçu ou changement de caisse. Seules les lignes que vous confirmez peuvent être partagées.','Private forecast in XAF. No debit, receipt or ledger change. Only confirmed items can be shared.'),'flow-note');
 const head=el('div',null,'flow-grid'),tabs=el('div',null,'flow-actions'),summary=el('div',null,'scenario-summary');
 const view=el('section',null,'scenario-view'),bottom=el('div',null,'flow-actions');
 body.append(groupLabel,banner,head,tabs,summary,view,bottom);
 const member=field(head,t('Membre','Member'),'who',active.map(m=>[m.id,(m.memberNumber?'N° '+m.memberNumber+' · ':'')+m.displayName]),me?.id);
 if(!manage)member.disabled=true;
 const meeting=field(head,moment,'meeting',[[ '',t('Prévision libre','Free projection')],...meetings.map(m=>[m.id,m.title+' · '+new Date(m.scheduledAt??m.openedAt).toLocaleDateString(t('fr-FR','en-GB'))])],meetings.find(m=>m.id===ctx.currentMeeting())?.id??meetings[0]?.id);
 const kinds={CONTRIBUTION:t('Cotisation','Contribution'),SAVINGS:t('Dépôt d’épargne','Savings deposit'),WITHDRAW:t('Retrait d’épargne','Savings withdrawal'),
   LOAN:t('Prêt décaissé','Loan issued'),ACCRUE:t('Intérêts sur le capital restant','Interest on outstanding principal'),REPAYMENT:t('Remboursement de prêt','Loan repayment'),
   DEBT:t('Dette à payer','Other debt'),FINE:t('Amende due','Fine due'),SETTLE:t('Règlement de dette ou d’amende','Pay debt or fine'),
   TONTINE:t('Cotisation de tontine','Savings circle payment'),POT:t('Pot brut reçu','Gross pot received'),FEE:t('Frais de retrait','Withdrawal fee'),
   PRIOR_PAID:t('Tontine déjà cotisée avant simulation','Contributions before simulation'),PRIOR_POT:t('Pot brut déjà reçu avant simulation','Gross pot before simulation'),
   KIND_IN:t('Apport en nature','Goods contributed'),KIND_OUT:t('Lot en nature reçu','Goods received'),
   ASSISTANCE:t('Aide reçue','Assistance received'),...(manage?{EXPENSE:t('Dépense collective','Group expense'),OTHER_IN:t('Autre recette','Other income')}:{})};
 const issue={CASH:t('Manque en caisse','Cash shortfall'),SAVINGS:t('Retrait supérieur à l’épargne','Insufficient savings'),DEBT:t('Dette insuffisante, maximum','Exceeds debt, maximum'),
   REPAYMENT:t('Remboursement excessif, maximum','Excess payment, maximum'),ELIGIBILITY:t('Sans épargnants admissibles, non réparti','No eligible savings, unallocated'),
   PRINCIPAL:t('Capital ou taux manquant','Principal or rate missing')};
 const pages=[t('Préparer','Plan'),t('Comparer','Compare'),t('Fin d’exercice','Year end'),t('Propositions','Proposals')];
 const empty=()=>({people:[],cash:null,rows:[],distribution:null,meeting:meeting.value});
 let data=empty(),page=0,editing=-1,pass=0;
 const key='eco.scenario.1.'+JSON.stringify([app.currentTenant(),actor,g.id,manage]);
 const name=id=>person(id)?.displayName||'—',origin=()=>data.people.find(x=>x.id===member.value)??{id:member.value};
 const forecast=()=>{
   const balances=new Map(data.people.map(x=>[x.id,x]));
   return projectScenario({...data,people:active.map(m=>balances.get(m.id)??{id:m.id})},app.scenarioMath);
 };
 const panel=()=>el('section',null,'flow-box'),grid=()=>el('div',null,'flow-grid');
 const message=txt=>{feedback.textContent=txt};
 const safe=()=>valid()&&ctx.manage()===manage&&ctx.group()?.id===g.id;
 function result(out){
   const p=out.positions.get(member.value);
   summary.replaceChildren();
   for(const [caption,value] of [[t('À verser','To pay'),p.paid],[t('À recevoir','To receive'),p.received],[t('Épargne','Savings'),p.savings],[t('Dettes finales','Final debts'),p.remaining]]){
     const k=el('span',caption);k.append(el('b',fmt(value)));summary.append(k);
   }
   const flow=el('p',t('Capital ','Principal ')+fmt(p.principal)+t(' · Intérêts dus ',' · Interest due ')+fmt(p.interest)+t(' · Autres dettes ',' · Other debts ')+fmt(p.debt));
   summary.append(flow);
   if(manage)summary.append(el('p',t('Caisse ','Cash ')+(out.cash==null?'?':fmt(out.cash))+' + '+fmt(out.income)+' − '+fmt(out.expense)+' = '+(out.balance==null?t('solde initial à préciser','opening balance needed'):fmt(out.balance))));
   for(const [id,a] of p.tontines){
     summary.append(el('p',(rubric(id)?.name??'—')+t(' · Cotisé ',' · Paid ')+fmt(a.paid)+t(' · Pot brut ',' · Gross ')+fmt(a.gross)+
      t(' · Frais ',' · Fees ')+fmt(a.fees)+t(' · Net ',' · Net ')+fmt(a.net)+(a.difference===0?t(' · Espèces équilibrées',' · Cash balanced'):a.difference>0?t(' · Reste à recevoir ',' · To receive ')+fmt(a.difference):t(' · Reste à cotiser ',' · Still due ')+fmt(-a.difference)),a.difference?'scenario-warning':''));
   }
   for(const a of p.goods.values()){
     const diff=p.cycles.get(a.rubric);
     summary.append(el('p',(rubric(a.rubric)?.name??'—')+' · '+a.delivered+' '+a.unit+t(' apportés, ',' contributed, ')+a.received+
      t(' reçus · Valeur donnée / reçue ',' received · Value delivered / received ')+fmt(a.paid)+' / '+fmt(a.gross)+
      t(' · Écart total argent et nature avant frais ',' · Overall cash and goods gap before fees ')+fmt(diff),diff?'scenario-warning':''));
   }
   for(const a of out.alerts)summary.append(el('p',(a.i==null?'':'#'+(a.i+1)+' · ')+issue[a.reason]+(a.due!==undefined?' '+fmt(a.due):'')+(!['CASH','ELIGIBILITY'].includes(a.reason)?t(' · Ligne exclue',' · Line ignored'):''),'scenario-warning'));
 }
 const controls=pages.map((label,i)=>btn(label,()=>show(i)));
 tabs.append(...controls);
 const show=(next=page)=>{
   if(!safe()){leave();return}
   const out=forecast();
   page=next;pass++;
   for(const [i,b] of controls.entries()){b.className=i===page?'primary':'secondary';b.setAttribute('aria-pressed',String(i===page))}
   view.replaceChildren();result(out);
   [editRows,compare,distribute,proposals][page](out);
   body.scrollTop=0;
 };
 const apply=(change,next=page)=>{
   const old=data;data={...data,...change};
   try{show(next)}catch(e){data=old;throw e}
 };
 member.onchange=()=>{editing=-1;show()};
 meeting.onchange=()=>{delete data.reminder;data.meeting=meeting.value;show()};
 function editRows(out){
   const initial=el('details'),init=grid(),who=origin();
   initial.append(el('summary',t('Point de départ · vérifier avant de simuler','Starting balances · review before simulating')),el('p',t('Les valeurs vides sont des hypothèses à zéro. Les montants de départ ne sont pas des versements. Les prêts de la personne sont regroupés.','Blank inputs assume zero. Opening balances are not payments. Loans are combined per member.')),init);
   const cash=manage?field(init,t('Caisse avant la séance','Opening cash'),'cash','number',data.cash??''):null;
   const startFields=Object.entries({principal:t('Capital à rembourser','Outstanding principal'),interest:t('Intérêts déjà dus','Unpaid interest'),debt:t('Autres dettes','Other debts'),savings:t('Épargne avant simulation','Starting savings')})
     .map(([k,label])=>[k,field(init,label,'start-'+k,'number',who[k]??'')]);
   const setStart=()=>{const x={id:who.id};for(const [k,input] of startFields)x[k]=franc(input.value||0);
     apply({people:data.people.filter(p=>p.id!==x.id).concat(x),cash:cash?.value?franc(cash.value):null})};
   if(manage)initial.append(btn(t('Lire la caisse et les dettes du dossier','Read cash and debts from records'),async()=>{
      const seq=pass;
      const [ledger,src]=await Promise.all([app.ledger().catch(()=>null),app.savingsYieldSourceData().catch(()=>null)]);
      if(!safe()||seq!==pass)return;
      const debt=ctx.debt(src,who.id);
      if(Number.isSafeInteger(ledger?.summary?.cashBalance))cash.value=String(ledger.summary.cashBalance);
      for(const [k,input] of startFields)if(Number.isSafeInteger(debt?.[k]))input.value=String(debt[k]);
      message(t('Dossier disponible sur cet appareil. Vérifiez l’épargne, les montants manquants et la date de synchronisation puis appliquez.','Available records on this device. Check savings, missing amounts and sync date before applying.'));
   }));
   initial.append(btn(t('Appliquer les soldes de départ','Use opening balances'),setStart,true));
   const form=grid(),line=data.rows[editing],box=panel();
   const op=field(form,t('Opération','Operation'),'operation',Object.entries(kinds),line?.kind);
   const cat=field(form,rubricWord,'category',[['',t('Hypothèse libre','Without category')],...all.map(r=>[r.id,r.name])],line?.rubric);
   const amount=field(form,t('Montant en francs CFA','Amount in XAF'),'amount','number',line?.amount??'');
   const quantity=field(form,t('Quantité entière','Whole quantity'),'quantity','number',line?.quantity??1);
   const unit=field(form,t('Unité ou article','Unit or item'),'unit','text',line?.unit??'');unit.maxLength=70;
   const period=field(form,moment+t(' simulée, 1 = prochaine',' number, 1 = next'),'period','number',line?.period??1);
   const repeat=field(form,t('Nombre de séances consécutives','Consecutive meetings'),'repeat','number',1);
   const weight=field(form,t('Coefficient du dépôt','Deposit weight'),'weight','number',line?.weight??1);
   const rate=field(form,t('Taux par période (%)','Rate per period (%)'),'rate','number',(line?.rate??0)/100);
   rate.step='.01';rate.inputMode='decimal';
   const priority=field(form,t('Ordre de paiement','Payment order'),'priority',[['CAPITAL_FIRST',t('Capital en premier','Principal first')],['INTEREST_FIRST',t('Intérêts en premier','Interest first')]],line?.priority);
   const hint=el('p','','flow-note');
   const tune=()=>{
     const goods=op.value.startsWith('KIND_');
     unit.parentElement.hidden=quantity.parentElement.hidden=!goods;
     amount.parentElement.firstChild.textContent=goods?t('Valeur par unité en francs CFA','Unit value in XAF'):t('Montant en francs CFA','Amount in XAF');
     const loan=['REPAYMENT','ACCRUE'].includes(op.value);
     rate.parentElement.hidden=!loan;priority.parentElement.hidden=op.value!=='REPAYMENT';amount.parentElement.hidden=op.value==='ACCRUE';
     weight.parentElement.hidden=op.value!=='SAVINGS';repeat.parentElement.hidden=!!line;
     hint.textContent=loan?t('Le taux porte une fois sur le capital restant. Indiquez zéro si la période est déjà comptée.','Rate applies once to principal. Use zero if the period is already charged.'):
       ['PRIOR_POT','PRIOR_PAID'].includes(op.value)?t('Historique sans nouveau flux de caisse.','Historical amount without new cash flow.'):
       t('Les opérations sont projetées dans l’ordre des séances.','Operations are projected in meeting order.');
   };
   op.onchange=tune;
   cat.onchange=()=>{const r=rubric(cat.value);if(!r)return;
     if(r.activityPlan?.contributionUnit)unit.value=r.activityPlan.contributionUnit;
     if(r.facets?.medium==='IN_KIND'&&!op.value.startsWith('KIND_'))op.value='KIND_IN';
     if(!line&&planTypes.includes(op.value)){
       const k=r.activityPlan?.kind||r.nature;
       if(planTypes.includes(k))op.value=k;
       if(!amount.value&&r.activityPlan?.nominalAmount?.amount)amount.value=String(r.activityPlan.nominalAmount.amount);
     }tune()};
   tune();
   const commit=btn(line?t('Corriger la ligne','Update item'):t('Ajouter à la simulation','Add to simulation'),()=>{
     const s=franc(period.value,1,1200),n=line?1:franc(repeat.value,1,Math.min(120,1201-s));
     const rows=data.rows.slice();
     const item={kind:op.value,member:member.value,rubric:cat.value,amount:op.value==='ACCRUE'?0:franc(amount.value,1),
       period:s,include:true,priority:priority.value,...(op.value.startsWith('KIND_')?{unit:unit.value.trim(),quantity:franc(quantity.value,1)}:{}),weight:op.value==='SAVINGS'?franc(weight.value,1,100000):1,
       rate:rate.parentElement.hidden?0:percent(rate.value)};
     if(line)rows[editing]=item;else for(let i=0;i<n;i++)rows.push({...item,period:s+i});
     if(rows.length>600)throw Error('LIMIT');
     const previous=editing;editing=-1;
     try{apply({rows},line?1:0)}catch(e){editing=previous;throw e}
     if(!line)message(t('Ajouté. Vérifiez ou modifiez chaque ligne dans Comparer.','Added. Review or edit items in Compare.'));
   },true);
   box.append(el('strong',line?t('Correction de la ligne ','Editing line ')+(editing+1):t('Nouvelle opération','New operation')),form,hint,commit);
   if(line)box.append(btn(t('Annuler la correction','Cancel edit'),()=>{editing=-1;show(1)}));
   view.append(initial,box);
   if(out.events.length)view.append(btn(t('Voir le détail des mouvements','Review changes')+' · '+out.events.length,()=>show(1)));
 }
 function percent(value){
   const raw=String(value).trim().replace(',','.');
   if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('NUMBER');
   return franc(Math.round(Number(raw)*100),0,10000);
 }
 function documentButtons(host,out,proposal=null){
   const id=member.value,who=person(id),seq=pass,when=meeting.value;
   if(!who)return;
   const personal=out.events.filter(e=>e.member===id&&!e.reason&&!['EXPENSE','OTHER_IN'].includes(data.rows[e.i]?.kind));
   if(!proposal&&!personal.length)return;
   const box=el('details',null,'flow-box scenario-export'),actions=el('div',null,'flow-actions');
   box.append(el('summary',proposal?t('Exporter ma proposition','Export payment plan'):t('Exporter la simulation individuelle','Export individual projection')));
   box.append(el('p',name(id)+' · '+(proposal?t('Le document contient seulement les rubriques proposées pour ce passage.','The document contains just the categories proposed for this meeting.'):t('Le document inclut les dettes et l’épargne de cette personne. Gardez-le privé. Les lignes écartées et les mouvements collectifs sont exclus.','The document includes this person’s debts and savings. Keep it private. Excluded items and group transactions are omitted.'))));
   const build=()=>{
     const now=ctx.members().find(m=>m.id===id&&m.groupId===g.id&&m.status==='active');
     if(!safe()||seq!==pass||id!==member.value||when!==meeting.value||app.currentActor()!==actor||!now||
         (!manage&&now.userId!==actor)||(when&&!ctx.meetings().some(m=>m.id===when&&m.groupId===g.id&&m.status!=='cancelled')))throw Error('MEMBER');
     const p=out.positions.get(id);
     const amount=n=>Number(n).toLocaleString(t('fr-FR','en-GB'))+' F CFA';
     const heading=proposal?t('Proposition de versement','Payment plan'):t('Simulation individuelle','Individual projection');
     const totals=proposal?[t('Total proposé','Proposed total')+' · '+amount(proposal.total)]:
       [[t('À verser','To pay'),p.paid],[t('À recevoir','To receive'),p.received],[t('Épargne finale','Closing savings'),p.savings],
        [t('Capital à rembourser','Outstanding principal'),p.principal],[t('Intérêts dus','Interest due'),p.interest],
        [t('Autres dettes','Other debts'),p.debt],[t('Dettes finales','Final debts'),p.remaining]].map(([k,v])=>k+' · '+amount(v));
     const rows=proposal?proposal.entries.map(x=>[rubric(x.rubricId)?.name??rubricWord,amount(x.amount)]):personal.map(e=>{
       const r=data.rows[e.i],category=r.rubric?(rubric(r.rubric)?.name??rubricWord):'';
       const description=kinds[r.kind]+(category&&category!==kinds[r.kind]?' · '+category:'');
       const value=r.kind==='ACCRUE'?r.rate/100+' %':r.unit?r.quantity+' '+r.unit+' × '+amount(r.amount):amount(r.amount);
       return [String(r.period),description,value];
     });
     let notice=t('Prévision privée. Aucun paiement enregistré. Ce document ne vaut pas reçu.','Private forecast. No payment has been recorded. This document is not a receipt.');
     if(!proposal){
       notice+=t(' Seules les opérations individuelles retenues et calculées figurent ici.',' Only selected, calculated personal entries are included.');
       if(out.alerts.some(a=>a.i!=null&&data.rows[a.i].member===id))notice+=t(' Des alertes restent à vérifier dans Eco.',' Review outstanding warnings in Eco.');
     }
     return scenarioDocument({title:heading,notice,group:g.name,who:now.displayName,meeting:meeting.selectedOptions[0]?.textContent||moment,
       rows,columns:proposal?[rubricWord,t('Montant prévu','Planned amount')]:[moment,t('Opération','Operation'),t('Montant ou taux','Amount or rate')],
       totals,stamp:new Date().toLocaleString(t('fr-FR','en-GB'))});
   };
   actions.append(btn(t('Télécharger Word','Download Word'),()=>downloadScenario(build())),
     btn(t('Aperçu PDF et impression','PDF preview and print'),()=>{
       if(!printScenario(build(),t))message(t('Autorisez l’ouverture de l’aperçu ou téléchargez le document Word.','Allow the preview window or download the Word document.'));
     }));
   box.append(actions);host.append(box);
 }
 function compare(out){
   if(!data.rows.length){view.append(el('p',t('Ajoutez un mouvement dans Préparer.','Add an operation under Plan.')));return}
   const buttons=el('div',null,'flow-actions');
   for(const include of [true,false])buttons.append(btn(include?t('Tout retenir','Include all'):t('Tout écarter','Exclude all'),()=>apply({rows:data.rows.map(r=>({...r,include}))})));
   view.append(buttons);
   documentButtons(view,out);
   const events=new Map(out.events.map(e=>[e.i,e]));
   for(const [i,r] of data.rows.entries()){
     const event=events.get(i),box=panel(),check=field(box,'#'+(i+1)+' · '+moment+' '+r.period+' · '+name(r.member)+' · '+kinds[r.kind]+(r.rubric?' / '+(rubric(r.rubric)?.name||'—'):'')+' · '+(r.kind==='ACCRUE'?r.rate/100+' %':r.unit?r.quantity+' '+r.unit+' × '+fmt(r.amount):fmt(r.amount)),'keep'+i,'checkbox',r.include);
     check.onchange=()=>{const pos=body.scrollTop;apply({rows:data.rows.map((x,j)=>i===j?{...r,include:check.checked}:x)});body.scrollTop=pos;d.querySelector('#flow-keep'+i)?.focus({preventScroll:true})};
     if(event){
       if(manage&&event.before!=null)box.append(el('p',t('Caisse ','Cash ')+fmt(event.before)+' → '+fmt(event.after)));
       if(event.allocation){
         const a=event.allocation;box.append(el('p',t('Intérêts de la période ','Period interest ')+fmt(a.interestAccrued)+t(' · Capital remboursé ',' · Principal paid ')+fmt(a.principalPaid)+t(' · Intérêts payés ',' · Interest paid ')+fmt(a.interestPaid)+t(' · Reste ',' · Remaining ')+fmt(a.totalDebtAfter)));
       }
     }
     const actions=el('div',null,'flow-actions');
     actions.append(btn(t('Corriger','Edit'),()=>{member.value=r.member;editing=i;show(0)}),btn(t('Supprimer','Remove'),()=>{editing=-1;apply({rows:data.rows.filter((_,j)=>i!==j)})}));
     box.append(actions);view.append(box);
   }
 }
 function distribute(out){
   if(!manage){
     const p=out.positions.get(member.value),a=panel(),estimate=field(a,t('Intérêts personnels estimés','Estimated personal interest'),'my-interest','number',0);
     const net=el('strong');estimate.oninput=()=>{net.textContent=estimate.validity.valid&&Number.isSafeInteger(p.savings+Number(estimate.value))?t('Enveloppe brute ','Gross envelope ')+fmt(p.savings+Number(estimate.value)):''};estimate.oninput();
     a.append(net,el('p',t('Aucune dette ne sera prélevée automatiquement. La répartition collective relève du groupe.','Debts are not deducted automatically. The group handles the collective distribution.')));view.append(a);return;
   }
   const config=data.distribution,form=grid();
   const total=field(form,t('Intérêts fictifs à répartir','Hypothetical interest pool'),'pool','number',config?.total??out.earning);
   const share=field(form,t('Part des épargnants (%)','Savers’ share (%)'),'share','number',(config?.share??10000)/100);share.step='.01';
   const method=field(form,t('Répartition','Allocation'),'method',[['BALANCE',t('Au prorata des soldes','Proportional to savings')],['TIME',t('Montant × durée','Amount × time')],['CUSTOM',t('Coefficients des dépôts','Deposit weights')]],config?.method);
   const through=field(form,t('Dernière séance éligible','Last eligible meeting'),'through','number',config?.through??Math.max(1,...out.events.map(e=>e.period)));
   const gate=field(form,t('Limiter aux séances avec prêt décaissé','Only meetings with an issued loan'),'gate','checkbox',config?.gate);
   view.append(el('p',t('Intérêts remboursés dans le scénario ','Interest paid in this scenario ')+fmt(out.earning)+t('. Dépôts encore présents, retraits imputés aux plus anciens. Épargne de départ supposée en première séance. Le reste du fonds va en réserve.','. Withdrawals reduce oldest deposits first. Opening savings start at meeting one. The remaining share goes to reserves.')),form,
     btn(t('Calculer les enveloppes','Calculate envelopes'),()=>apply({distribution:{total:franc(total.value),share:percent(share.value),through:franc(through.value,1,1200),method:method.value,gate:gate.checked}}),true));
   if(!config)return;
   const report=panel();
   report.append(el('strong',t('Réparti ','Allocated ')+fmt(out.distributed)+t(' · Réserve ',' · Reserve ')+fmt(out.reserve)+t(' · Non attribué ',' · Unallocated ')+fmt(out.undistributed)));
   for(const p of out.positions.values())if(p.envelope||p.remaining)report.append(el('p',name(p.id)+' · '+fmt(p.savings)+' + '+fmt(p.rights)+' = '+fmt(p.envelope)+t(' · Dettes à part ',' · Separate debts ')+fmt(p.remaining)));
   report.append(el('strong',t('Enveloppes brutes ','Gross envelopes ')+fmt(out.envelopes)),el('p',t('Caisse après distribution éventuelle ','Cash after possible payout ')+(out.closingAfterPayout==null?'—':fmt(out.closingAfterPayout)),out.closingAfterPayout<0?'scenario-warning':''));
   form.oninput=()=>{report.hidden=true};view.append(report);
 }
 function proposals(out){
   const m=meetings.find(x=>x.id===meeting.value && x.groupId===g.id),id=member.value,proposal=contributionPlan(data.rows,id);
   const plan=panel(),seq=pass;
   const render=(parent,p)=>{
     for(const entry of p.entries)parent.append(el('p',(rubric(entry.rubricId)?.name??t('Rubrique indisponible','Unavailable category'))+' · '+fmt(entry.amount)));
     parent.append(el('strong',t('Total proposé ','Proposed total ')+fmt(p.total)));
   };
   plan.append(el('strong',name(id)),el('p',t('Uniquement les cotisations, dépôts, versements de tontine et remboursements retenus pour la première séance et reliés à une rubrique.','Only selected first-meeting contributions, deposits, savings circle payments and repayments linked to a category.')));
   render(plan,proposal);view.append(plan);
   const eligible=proposal.total>0&&!out.alerts.some(a=>a.i!=null&&data.rows[a.i].member===id&&data.rows[a.i].period===1)&&proposal.entries.every(e=>{
     const r=rubric(e.rubricId);
     return r?.facets?.medium==='CASH'&&r.nature!=='LOAN'&&(r.facets.direction==='INFLOW'||r.facets.direction==='MIXED'&&r.activityPlan?.contributionMode==='MONEY');
   });
   const use=(who,p,claim)=>{
     if(!m||!safe()||pass!==seq||!person(who))return;
     ctx.prepare(person(who),m.id,{...p,claim});leave();
   };
   if(eligible)documentButtons(plan,out,proposal);
   if(manage&&m&&eligible)plan.append(btn(t('Vérifier dans Répartir','Review in Allocate'),()=>use(id,proposal),true));
   if(!eligible&&proposal.total)plan.append(el('p',t('Vérifiez les alertes et les rubriques en espèces avant toute transmission.','Check alerts and cash categories before sharing.')));
   if(id===me?.id){
     const calendar=el('details'),form=grid();
     calendar.append(el('summary',t('Programmer mes rappels','Schedule my reminders')));
     const time=new Date(data.reminder?.time||m?.scheduledAt||m?.openedAt||Date.now());
     const date=field(form,t('Date et heure locales','Local date and time'),'date','datetime-local',new Date(time.getTime()-time.getTimezoneOffset()*60000).toISOString().slice(0,16));
     const minutes=field(form,t('Minutes avant la séance, séparées par une virgule. 0 pour le début.','Minutes before meeting, comma separated. Use 0 for start.'),'alarms','text',data.reminder?.minutes?.join(', ')||'1440, 60, 0');
     calendar.append(form,btn(t('Garder le scénario et les rappels dans Eco','Save plan and reminders in Eco'),()=>{
       const at=new Date(date.value),list=minutes.value.split(',').map(x=>franc(x));
       calendarFile(at,list,'validation');
       data.reminder={time:at.getTime(),minutes:list};
       storePlan();
       message(t('Rappels sur l’accueil de cet appareil. Importez le calendrier pour être prévenu quand Eco est fermé.','Reminders on this device’s home screen. Import the calendar for alerts when Eco is closed.'));
     }),el('p',t('Importez le fichier dans votre calendrier. Les alertes dépendent de ses réglages. Aucun nom ni montant n’y figure.','Import into your calendar. Alerts depend on calendar settings. Names and amounts are omitted.')),
       btn(t('Télécharger les rappels','Download reminders'),()=>{
        const file=calendarFile(new Date(date.value),minutes.value.split(',').map(x=>franc(x)),crypto.randomUUID());
        const a=el('a');a.href=URL.createObjectURL(new Blob([file],{type:'text/calendar;charset=utf-8'}));a.download='Eco-seance.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
       }));view.append(calendar);
   }
   if(!m){plan.append(el('p',t('Choisissez une séance ouverte pour transmettre ou préparer la saisie.','Choose an open meeting to share or prepare entries.')));return}
   const inbox=panel();view.append(inbox);
   const current=()=>safe()&&seq===pass&&meeting.value===m.id;
   const refresh=async()=>{
     inbox.replaceChildren(el('p',t('Lecture des propositions…','Reading proposals…')));
     try{
       const rows=await app.meetingPlans(m.id);if(!current())return;
       inbox.replaceChildren();
       const mine=rows.find(r=>r.createdBy===actor);
       const send=async(action,r,entries)=>{
         if(!current())return;
         await app.meetingPlans(m.id,{action,expectedVersion:r?.data.version??0,membershipId:r?.data.membershipId??me.id,entries});
         if(current()){message(t('Proposition actualisée. Aucun paiement enregistré.','Proposal updated. No payment recorded.'));await refresh()}
       };
       if(me?.id===id&&eligible){
         const check=field(inbox,t('Je confirme l’envoi de ces montants aux gestionnaires.','I confirm sharing these amounts with managers.'),'consent','checkbox');
         inbox.append(btn(mine?.status==='ACTIVE'?t('Remplacer ma proposition','Replace my proposal'):t('Transmettre ma proposition','Send my proposal'),()=>{
           if(!check.checked){check.focus();message(t('Confirmez votre accord avant l’envoi.','Confirm before sharing.'));return}
           return send('SHARE',mine,proposal.entries);
         },true));
       }
       const pending=rows.filter(r=>r.status==='ACTIVE');
       inbox.append(el('strong',t('À examiner ','For review ')+pending.length));
       for(const r of rows.filter(r=>r.status!=='ARCHIVED'&&(r.status==='ACTIVE'||r.createdBy===actor))){
         const who=r.data.membershipId,bubble=el('article',null,'scenario-bubble');
         const entries=JSON.parse(r.data.entries),p={entries,total:entries.reduce((s,e)=>s+e.amount,0)};
         bubble.append(el('strong',name(who)+' · '+(r.data.action==='RETURN'?t('À revoir','Needs changes'):r.status==='DONE'?t('Examinée, vérifier le reçu','Reviewed, check receipt'):t('En attente','Pending'))));
         render(bubble,p);
         if(r.status==='ACTIVE'){
           if(r.createdBy===actor)bubble.append(btn(t('Retirer ma proposition','Withdraw proposal'),()=>send('WITHDRAW',r)));
           if(manage)bubble.append(btn(t('Examiner et ajuster','Review and adjust'),()=>use(who,p,async()=>{
             if(!ctx.manage()||app.activeGroup()!==g.id||app.currentActor()!==actor)return false;
             await app.meetingPlans(m.id,{action:'REVIEW',expectedVersion:r.data.version,membershipId:who});return true;
           }),true),btn(t('Renvoyer pour correction','Return for correction'),()=>send('RETURN',r)));
         }
         inbox.append(bubble);
       }
     }catch{if(current())inbox.replaceChildren(el('p',t('Lecture indisponible. Conservez votre scénario sur cet appareil et réessayez en ligne.','Unavailable. Save the scenario on this device and retry online.')))}
     if(current())inbox.append(btn(t('Actualiser les propositions','Refresh proposals'),refresh));
   };
   void refresh();
 }
 function storePlan(){
   if(!safe())return;
   localStorage.setItem(key,JSON.stringify(data));restore.hidden=false;window.dispatchEvent(new Event('eco:plan-saved'));
   message(t('Scénario privé enregistré pour ce compte et ce groupe sur cet appareil.','Private scenario saved for this account and group on this device.'));
 }
 const save=btn(t('Garder sur cet appareil','Save on device'),storePlan);
 function loadPlan(){
   const saved=JSON.parse(localStorage.getItem(key)||'null');
   if(!saved||!Array.isArray(saved.people)||!Array.isArray(saved.rows)||saved.rows.length>600||saved.rows.some(r=>!person(r.member)||!Object.hasOwn(kinds,r.kind)||r.rubric&&!rubric(r.rubric)))throw Error('CONFLICT');
   if(data.rows.length&&!window.confirm(t('Remplacer la simulation affichée par la version enregistrée ?','Replace this simulation with the saved version?')))return;
   editing=-1;meeting.value=meetings.some(m=>m.id===saved.meeting)?saved.meeting:'';
   apply({...saved,meeting:meeting.value},1);
 }
 const restore=btn(t('Reprendre','Restore'),loadPlan);
 try{restore.hidden=!localStorage.getItem(key)}catch{restore.hidden=true;save.hidden=true}
 bottom.append(save,restore,btn(t('Effacer le scénario','Clear scenario'),()=>{
   if(!window.confirm(t('Effacer cette simulation et sa copie locale ? Les propositions déjà transmises restent disponibles.','Clear simulation and saved copy? Shared proposals remain available.')))return;
   localStorage.removeItem(key);restore.hidden=true;window.dispatchEvent(new Event('eco:plan-saved'));data=empty();editing=-1;show(0);
 }));
 show();
 if(resume&&!restore.hidden)restore.click();
}
