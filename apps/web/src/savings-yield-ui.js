import {projectSavingsDeposits,renderSavingsDepositTable} from './financial-summary-tables.js';
const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
const value=id=>String(document.getElementById(id)?.value??'').trim();
const number=id=>Number(value(id));
const months=[['JAN','Janvier',9],['FEB','Février',8],['MAR','Mars',7],['APR','Avril',6],['MAY','Mai',5],['JUN','Juin',4],['JUL','Juillet',3],['AUG','Août',2],['SEP','Septembre',1],['OCT','Octobre',0.5],['NOV','Novembre',0],['DEC','Décembre',0]];
const monthSession=new Map(months.map((m,i)=>[m[0],i+1]));

export function mountSavingsYieldUI({app,getMembers,notify=()=>{},showError=console.error,fmt=n=>String(n),isManager=()=>false}){
  const form=document.getElementById('yieldDepositForm'),eventForm=document.getElementById('yieldEventForm'),root=document.getElementById('yieldDepositList'),eventRoot=document.getElementById('yieldEventList'),result=document.getElementById('yieldResult'),coefRoot=document.getElementById('yieldCoefficients'),schoolCoefRoot=document.getElementById('yieldSchoolCoefficients');
  if(!form||!root||!result||!coefRoot)return{refresh:async()=>{}};
  const deposits=[],events=[];let seq=0,eventSeq=0,canonicalLoaded=false,canonicalRefreshTimer=0,canonicalData=null,policyHydratedGroup='';const canonicalSummary=document.getElementById('yieldCanonicalSummary'),canonicalTables=document.getElementById('yieldCanonicalTables'),healthSummary=document.getElementById('yieldHealthSummary'),interestEvolution=document.getElementById('yieldInterestEvolution'),autoSyncStatus=document.getElementById('yieldAutoSyncStatus');
  const option=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o;};
  if(!coefRoot.children.length)for(const [key,label,coef] of months){const l=el('label',label);const i=el('input');i.type='number';i.step='0.1';i.min='0';i.value=String(coef);i.dataset.period=key;l.append(i);coefRoot.append(l);}
  const schoolDefaults=new Map([['JAN',7],['FEB',6],['MAR',5],['APR',4],['MAY',3],['JUN',2],['JUL',1],['AUG',0],['SEP',0],['OCT',0],['NOV',0],['DEC',0]]);
  if(schoolCoefRoot&&!schoolCoefRoot.children.length)for(const [key,label] of months){const l=el('label',label);const i=el('input');i.type='number';i.step='0.1';i.min='0';i.value=String(schoolDefaults.get(key)??0);i.dataset.period=key;l.append(i);schoolCoefRoot.append(l);}
  const period=document.getElementById('yieldDepositPeriod');if(period&&!period.children.length)for(const [key,label] of months)period.append(option(key,label));

  const coefficientsFrom=root=>{const out={};for(const input of root?.querySelectorAll('input[data-period]')??[])out[input.dataset.period]=Number(input.value);return out;};
  const coefficients=()=>coefficientsFrom(coefRoot),schoolCoefficients=()=>coefficientsFrom(schoolCoefRoot);
  const bps=v=>Math.round(Number(v)*100);
  const eligiblePeriods=map=>Object.entries(map).filter(([,coef])=>Number(coef)>0).map(([key])=>key);

  // Historical manual input for simulation remains separate from the
  // canonical Ledger-driven member/session matrices below. Never merge entries
  // by approximate names, dates or amounts.
  let depositFundFilter='ALL',depositMemberFilter='ALL',depositPage=0;
  const renderDeposits=()=>{
    root.replaceChildren();
    const members=getMembers(),memberById=new Map(members.map(m=>[String(m.id),m]));
    const filters=el('div',undefined,'yield-deposit-toolbar');
    const fundSelect=el('select');fundSelect.setAttribute('aria-label','Filtrer les dépôts par fonds');
    for(const [v,t] of [['ALL','Tous les fonds'],['CLASSIC','Épargne classique'],['SCHOOL','Épargne scolaire']])fundSelect.append(option(v,t));
    fundSelect.value=depositFundFilter;fundSelect.onchange=()=>{depositFundFilter=fundSelect.value;depositPage=0;renderDeposits();};
    const memberSelect=el('select');memberSelect.setAttribute('aria-label','Filtrer les dépôts par membre');
    memberSelect.append(option('ALL','Tous les membres'));
    for(const m of members)memberSelect.append(option(String(m.id),String(m.displayName??m.id)));
    if(!members.some(m=>String(m.id)===depositMemberFilter))depositMemberFilter='ALL';
    memberSelect.value=depositMemberFilter;memberSelect.onchange=()=>{depositMemberFilter=memberSelect.value;depositPage=0;renderDeposits();};
    const hint=el('small','Dépôts de la simulation manuelle · les dépôts comptabilisés figurent dans les matrices canoniques.','hint');
    filters.append(fundSelect,memberSelect);root.append(hint,filters);
    const projection=projectSavingsDeposits({deposits,members,rubricFilter:depositFundFilter,memberFilter:depositMemberFilter});
    const {table,page,pages}=renderSavingsDepositTable(projection,{fmt,memberPage:depositPage,periodName:key=>months.find(m=>m[0]===key)?.[1]??key,onRemove:d=>{const i=deposits.indexOf(d);if(i!==-1)deposits.splice(i,1);renderDeposits();}});
    depositPage=page;const wrap=el('div',undefined,'matrix-wrap');wrap.append(table);root.append(wrap);
    if(pages>1){
      const pager=el('div',undefined,'yield-deposit-pager');
      const previous=el('button','← Précédent','secondary');previous.type='button';previous.disabled=depositPage===0;
      previous.onclick=()=>{depositPage--;renderDeposits();};
      const next=el('button','Suivant →','secondary');next.type='button';next.disabled=depositPage>=pages-1;
      next.onclick=()=>{depositPage++;renderDeposits();};
      pager.append(previous,el('span','Page '+(depositPage+1)+' / '+pages+' · '+projection.members.length+' membres'),next);root.append(pager);
    }
  };
  const renderEvents=()=>{
    if(!eventRoot)return;eventRoot.replaceChildren();
    if(!events.length){eventRoot.append(el('p','Ajoutez les prêts/remboursements réels si vous voulez comparer avec le capital réellement productif.','hint'));return;}
    const labels={LOAN_DISBURSEMENT:'Prêt',LOAN_PRINCIPAL_REPAYMENT:'Remboursement principal',LOAN_INTEREST_RECEIPT:'Intérêt encaissé'};
    for(const e of events){
      const row=el('article',undefined,'item');row.append(el('strong',labels[e.type]??e.type),el('span','séance '+e.session+' · '+e.loanId+' · '+fmt(e.amount),'pill'));
      const b=el('button','Retirer','link-btn');b.type='button';b.onclick=()=>{events.splice(events.indexOf(e),1);renderEvents();};row.append(b);eventRoot.append(row);
    }
  };
  const populateMembers=()=>{
    for(const id of ['yieldDepositMember','yieldEventMember']){const select=document.getElementById(id);if(!select)continue;const previous=select.value;select.replaceChildren(option('','Choisir un membre'));for(const m of getMembers())select.append(option(m.id,m.displayName));if([...select.options].some(o=>o.value===previous))select.value=previous;}
  };
  const renderSeriesTable=(title,entries,data,note='')=>{
    const section=el('section',undefined,'yield-canonical-series'),h=el('h3',title);section.append(h);if(note)section.append(el('p',note,'hint'));
    const wrap=el('div',undefined,'matrix-wrap'),table=el('table',undefined,'meeting-matrix'),head=el('thead'),hr=el('tr');hr.append(el('th','Membre'));
    const meetingRows=data?.meetings??[];for(const meeting of meetingRows)hr.append(el('th','S'+String(meeting.session??'')));hr.append(el('th','Total'));head.append(hr);table.append(head);
    const by=new Map();for(const item of entries??[]){const key=String(item.memberId)+'|'+String(item.meetingId??'');by.set(key,(by.get(key)??0)+Number(item.amount??0));}
    const body=el('tbody'),columnTotals=new Map(),membersRows=(data?.members??[]).filter(x=>x.status!=='left');
    for(const member of membersRows){const tr=el('tr');tr.append(el('th',member.displayName??member.id));let rowTotal=0;for(const meeting of meetingRows){const amount=Number(by.get(String(member.id)+'|'+String(meeting.id))??0);rowTotal+=amount;columnTotals.set(meeting.id,(columnTotals.get(meeting.id)??0)+amount);tr.append(el('td',amount?fmt(amount):'—'));}tr.append(el('td',fmt(rowTotal)));body.append(tr);}
    const total=el('tr',undefined,'table-total-row');total.append(el('th','TOTAL'));let grand=0;for(const meeting of meetingRows){const amount=Number(columnTotals.get(meeting.id)??0);grand+=amount;total.append(el('td',fmt(amount)));}total.append(el('td',fmt(grand)));body.append(total);table.append(body);wrap.append(table);section.append(wrap);return section;
  };
  const renderCanonicalSummary=data=>{
    if(!canonicalSummary)return;canonicalSummary.replaceChildren();canonicalTables?.replaceChildren();healthSummary?.replaceChildren();
    const totals=data?.totals??{},dynamic=(data?.savingsSeries??[]).map(x=>[x.name,x.total]),cards=[...dynamic,['Remboursements de capital',totals.totalPrincipalRepaid??0],['Intérêts réellement collectés',totals.recoveredInterest??0],['Capital prêts en cours',totals.outstandingPrincipal??0],['Intérêts dus en cours',totals.outstandingInterest??0],['Intérêts prochaine séance',totals.nextInterestProjected??0],['Autres dettes',totals.otherDebt??0],['Dette exigible',totals.totalDebt??0],['Dette + prochaine échéance',totals.totalDebtIncludingNextInterest??totals.totalDebt??0]];
    for(const [label,amount] of cards){const card=el('div');card.append(el('span',label),el('strong',fmt(Number(amount??0))));canonicalSummary.append(card);}
    const health=data?.health;if(health&&healthSummary){const box=el('article',undefined,'item');box.append(el('strong','Simulation de santé financière demandée'),el('p','(Total remboursements de capital + Total intérêts collectés) – Total dettes en cours ≥ (Total Épargne + autres rubriques d’Épargne)','truth-notice'),el('p','Gauche : '+fmt(Number(health.left??0))+' · Total épargne : '+fmt(Number(health.right??0))+' · Écart : '+fmt(Number(health.difference??0))),el('p',health.passes?'Indicateur satisfait pour cette formule.':'Indicateur non satisfait pour cette formule.','hint'));const future=data?.healthWithNext;if(future)box.append(el('p','Stress prochaine échéance : après ajout des intérêts projetés de la séance suivante, gauche '+fmt(Number(future.left??0))+' · écart '+fmt(Number(future.difference??0))+'. Cette projection reste distincte de la dette actuellement exigible.','hint'));healthSummary.append(box);}
    if(canonicalTables){for(const series of data?.savingsSeries??[])canonicalTables.append(renderSeriesTable('Rubrique Épargne · '+series.name,series.entries,data,'Données automatiques par membre et par séance.'));canonicalTables.append(renderSeriesTable('Remboursements de capital',data?.repayments??[],data,'Le principal et les intérêts sont séparés par le moteur Prêts même lorsqu’un paiement a été saisi globalement.'));canonicalTables.append(renderSeriesTable('Intérêts collectés',data?.interestReceipts??[],data,'Intérêts réellement encaissés et attribués aux périodes de prêt.'));}
  };
  const loanSessionsFor=data=>[...new Set((data?.loanDisbursements??[]).filter(x=>!x.localPending&&!!x.ledgerEntryId&&x.amount>0).map(x=>Number(x.session??0)).filter(x=>Number.isSafeInteger(x)&&x>0))];
  const officialEligibleDeposits=(source=deposits,data=canonicalData,maxSession=Infinity)=>{
    const mode=value('yieldEligibilityPolicy')||String(data?.distributionPolicy?.eligibilityPolicy??'ALL_DEPOSITS'),loanSessions=loanSessionsFor(data);
    const out=[];
    for(const fund of ['CLASSIC','SCHOOL']){
      const cutoff=number(fund==='SCHOOL'?'yieldEligibleThroughSchool':'yieldEligibleThrough')||number('yieldEndSession')||12;
      const rows=source.filter(d=>d.fund===fund&&Number(d.session??1)<=maxSession);
      const eligible=app.savingsEligibleDeposits?app.savingsEligibleDeposits(rows,mode,loanSessions,cutoff):rows.filter(d=>Number(d.session??1)<=cutoff&&(mode==='ALL_DEPOSITS'||loanSessions.includes(Number(d.session??1))));
      out.push(...eligible);
    }
    return out;
  };
  const groupScope=()=>JSON.stringify([app.currentActor?.(),app.currentTenant?.(),app.activeGroup?.()]);
  let loadNumber=0;
  const splitFor=total=>{
    const shares=[['CLASSIC','yieldClassicShare'],['SCHOOL','yieldSchoolShare'],['BORROWER','yieldBorrowerShare'],['OFFICE','yieldOfficeShare'],['RESERVE','yieldReserveShare']].map(([key,id])=>({key,basisPoints:bps(number(id))}));
    return Object.fromEntries(app.splitSavingsPool(total,shares).map(x=>[x.key,x.amount]));
  };
  const borrowerRewardPool=()=>splitFor(number('yieldInterestPool')).BORROWER;
  const borrowerRewardSolvency=(data,pool=borrowerRewardPool())=>{
    const t=data?.totals??{},basis=Number(t.totalSavings??0)+Number(t.totalPrincipalRepaid??0)+Number(t.recoveredInterest??0)-Number(t.totalDebt??0),cash=Number(t.cashBalance??0);
    return{ok:pool<=0||(basis>0&&cash>=pool),basis,cash,pool};
  };
  const appendBorrowerReward=async(data=canonicalData)=>{
    const pool=borrowerRewardPool();if(pool<=0)return;
    const health=borrowerRewardSolvency(data,pool),section=el('section',undefined,'yield-borrower-reward');
    section.append(el('h3','Prime emprunteurs / rétrocommission'));
    if(!health.ok){section.append(el('p','Prime non distribuable pour cette simulation : la balance Épargne + remboursements + intérêts encaissés doit rester positive face aux dettes en cours et la caisse doit couvrir le pool de prime. Balance : '+fmt(health.basis)+' · caisse : '+fmt(health.cash)+' · prime : '+fmt(pool),'truth-notice'));result.append(section);return;}
    const cycles=loanCycles().filter(x=>x.memberId);
    if(!cycles.length){section.append(el('p','Aucun prêt totalement remboursé et attribuable à un membre pour cette prime.','hint'));result.append(section);return;}
    const reward=await app.previewBorrowerReward({interestPool:pool,endSession:number('yieldEndSession')||12,mode:value('yieldBorrowerWeightMode')||'VOLUME_TIME_INTEREST',loans:cycles.map(x=>({loanId:x.loanId,memberId:x.memberId,principal:x.principal,disbursedSession:x.disbursedSession,repaidSession:x.repaidSession,realizedInterest:x.realizedInterest}))});
    section.append(el('p','Pool emprunteurs : '+fmt(pool)+' · prêts éligibles : '+reward.eligibleLoanCount,'truth-notice'));
    for(const row of reward.members??[]){const member=getMembers().find(x=>x.id===row.memberId);section.append(el('p',(member?.displayName??row.memberId)+' → '+fmt(row.interest)+' · poids '+Math.round(Number(row.weightedScore??0)).toLocaleString('fr-FR')));}
    for(const line of reward.explanation??[])section.append(el('p',line,'hint'));result.append(section);
  };
  const renderInterestEvolution=async data=>{
    if(!interestEvolution)return;interestEvolution.replaceChildren();
    const meetings=data?.meetings??[],memberRows=(data?.members??[]).filter(x=>x.status!=='left'),allDeposits=data?.deposits??[],pool=Number(data?.totals?.recoveredInterest??0);
    interestEvolution.append(el('h3','Répartition provisoire des intérêts · évolution par séance'),el('p','Projection de suivi non scellée, rétrospective : le pool actuellement réellement encaissé est réappliqué aux droits nés à chaque séance. La date à laquelle un emprunteur paie finalement ses intérêts ne devient jamais la date de naissance du droit des épargnants. La politique du groupe décide si tous les dépôts de la fenêtre sont éligibles ou uniquement les dépôts des séances où au moins un prêt a effectivement été débloqué.','truth-notice'));
    if(!meetings.length||!memberRows.length){interestEvolution.append(el('p','Aucune séance ou aucun membre disponible.','hint'));return;}
    const envelope=splitFor(pool),overview=el('div',undefined,'eco-cash-metrics');
    for(const [key,label] of [['CLASSIC','Épargne classique'],['SCHOOL','Épargne scolaire'],['BORROWER','Emprunteurs'],['OFFICE','Bureau'],['RESERVE','Réserve']]){
      const metric=el('div');metric.append(el('span',label),el('strong',fmt(envelope[key])));overview.append(metric);
    }
    interestEvolution.append(overview,el('p','Total des enveloppes · '+fmt(pool)+' · Parts arrondies ensemble au franc. Les montants sans bénéficiaire restent à arbitrer.','hint'));
    if(data.localPending||data.offline)interestEvolution.append(el('p','Projection locale à rapprocher avant toute répartition définitive.','truth-notice'));
    if(data.warnings?.some(x=>/RECONCILIATION_REQUIRED|SOURCE_VARIANCE|LEGACY_INTEREST/.test(x)))interestEvolution.append(el('p','Écart entre le journal et les anciens tableaux. Vérifiez les encaissements avant toute décision.','truth-notice'));
    if(data.warnings?.includes('LOAN_EVIDENCE_UNCONFIRMED'))interestEvolution.append(el('p','Certaines sorties sans preuve de décaissement valide sont exclues des séances ouvrant droit aux intérêts.','truth-notice'));
    const allocations=new Map(),columnTotals=new Map(),loanSessions=loanSessionsFor(data),policy=value('yieldEligibilityPolicy')||'ALL_DEPOSITS';
    for(const meeting of meetings){
      const session=Number(meeting.session??1);let totalColumn=0;
      for(const fund of ['CLASSIC','SCHOOL']){
        const fundPoolValue=envelope[fund];if(fundPoolValue<=0)continue;
        const cutoff=number(fund==='SCHOOL'?'yieldEligibleThroughSchool':'yieldEligibleThrough')||number('yieldEndSession')||12;
        const candidates=allDeposits.filter(x=>x.fund===fund&&Number(x.session??1)<=session);
        const eligible=app.savingsEligibleDeposits?app.savingsEligibleDeposits(candidates,policy,loanSessions,cutoff):candidates.filter(d=>Number(d.session??1)<=cutoff&&(policy==='ALL_DEPOSITS'||loanSessions.includes(Number(d.session??1))));
        if(!eligible.length)continue;
        try{
          const preview=await app.previewSavingsYield({interestPool:fundPoolValue,deposits:eligible.map(d=>({id:d.id,memberId:d.memberId,amount:d.amount,periodKey:d.periodKey,fund:d.fund})),coefficients:fund==='SCHOOL'?schoolCoefficients():coefficients(),mode:value('yieldMode')||'EXACT_WEIGHTED_DEPOSITS',amountPower:number('yieldAmountPower')||0.75});
          for(const row of preview.members??[]){const key=String(row.memberId)+'|'+String(meeting.id);allocations.set(key,Number(allocations.get(key)??0)+Number(row.interest??0));}
          totalColumn+=Number(preview.distributedInterest??0);
        }catch{}
      }
      const borrowerPool=envelope.BORROWER,health=borrowerRewardSolvency(data,borrowerPool);
      if(borrowerPool>0&&health.ok){
        const eligibleLoans=loanCycles().filter(x=>x.memberId&&Number(x.disbursedSession)<=session&&x.repaidSession!==undefined&&Number(x.repaidSession)<=session);
        if(eligibleLoans.length)try{
          const reward=await app.previewBorrowerReward({interestPool:borrowerPool,endSession:number('yieldEndSession')||12,mode:value('yieldBorrowerWeightMode')||'VOLUME_TIME_INTEREST',loans:eligibleLoans.map(x=>({loanId:x.loanId,memberId:x.memberId,principal:x.principal,disbursedSession:x.disbursedSession,repaidSession:x.repaidSession,realizedInterest:x.realizedInterest}))});
          for(const row of reward.members??[]){const key=String(row.memberId)+'|'+String(meeting.id);allocations.set(key,Number(allocations.get(key)??0)+Number(row.interest??0));}
          totalColumn+=Number(reward.distributedInterest??0);
        }catch{}
      }
      columnTotals.set(meeting.id,totalColumn);
    }
    if(data!==canonicalData)return;
    const policyText=policy==='LOAN_SESSION_GATE'?'Séance avec prêt : tous ses dépôts éligibles dans la fenêtre. Séance sans prêt : aucun dépôt éligible.':'Tous les dépôts de la fenêtre sont éligibles, qu’un prêt ait été accordé ou non pendant leur séance.';
    interestEvolution.append(el('p',policyText,'hint'));
    const wrap=el('div',undefined,'matrix-wrap'),table=el('table',undefined,'meeting-matrix'),head=el('thead'),hr=el('tr');hr.append(el('th','Membre'));for(const meeting of meetings)hr.append(el('th','S'+String(meeting.session??'')));hr.append(el('th','Dernière projection'));head.append(hr);table.append(head);
    const body=el('tbody');for(const member of memberRows){const tr=el('tr');tr.append(el('th',member.displayName??member.id));let latest=0;for(const meeting of meetings){const amount=Number(allocations.get(String(member.id)+'|'+String(meeting.id))??0);if(amount||allocations.has(String(member.id)+'|'+String(meeting.id)))latest=amount;tr.append(el('td',amount?fmt(amount):'—'));}tr.append(el('td',fmt(latest)));body.append(tr);}const totalsRow=el('tr',undefined,'table-total-row');totalsRow.append(el('th','TOTAL'));let latestTotal=0;for(const meeting of meetings){const amount=Number(columnTotals.get(meeting.id)??0);if(columnTotals.has(meeting.id))latestTotal=amount;totalsRow.append(el('td',fmt(amount)));}totalsRow.append(el('td',fmt(latestTotal)));body.append(totalsRow);table.append(body);wrap.append(table);interestEvolution.append(wrap);
  };
  const hydrateDistributionPolicy=data=>{
    const group=String(app.activeGroup?.()??''),p=data?.distributionPolicy??{};if(!group||policyHydratedGroup===group)return;policyHydratedGroup=group;
    const set=(id,v)=>{const node=document.getElementById(id);if(node&&!node.dataset.userEdited&&v!==undefined&&v!==null)node.value=String(v);};
    set('yieldEligibilityPolicy',p.eligibilityPolicy??'ALL_DEPOSITS');set('yieldClassicShare',Number(p.classicShareBasisPoints??7000)/100);set('yieldSchoolShare',Number(p.schoolShareBasisPoints??1000)/100);set('yieldBorrowerShare',Number(p.borrowerShareBasisPoints??0)/100);set('yieldOfficeShare',Number(p.officeShareBasisPoints??2000)/100);set('yieldReserveShare',Number(p.reserveShareBasisPoints??0)/100);set('yieldBorrowerWeightMode',p.borrowerWeightMode??'VOLUME_TIME_INTEREST');set('yieldEligibleThrough',p.eligibleThroughClassic??10);set('yieldEligibleThroughSchool',p.eligibleThroughSchool??7);set('yieldPoolingMode',p.poolingMode??'POOLED');set('yieldResidualPolicy',p.residualPolicy??'TIME_WEIGHTED');
    const status=document.getElementById('yieldPolicyStatus');if(status)status.textContent='Politique active · '+(value('yieldEligibilityPolicy')==='LOAN_SESSION_GATE'?'éligibilité par séance ayant un prêt':'tous dépôts dans la fenêtre')+' · clé '+[number('yieldClassicShare'),number('yieldSchoolShare'),number('yieldBorrowerShare'),number('yieldOfficeShare'),number('yieldReserveShare')].join('/')+' %.';
  };
  const loadCanonical=async(forcePool=false)=>{
    if(!isManager())return;const requested=++loadNumber,scope=groupScope();const data=await app.savingsYieldSourceData();
    if(requested!==loadNumber||scope!==groupScope()||!isManager())return;
    canonicalLoaded=true;canonicalData=data;hydrateDistributionPolicy(data);
    deposits.splice(0,deposits.length,...(data.deposits??[]).map(d=>({...d,id:'canonical:'+d.id})));
    const cycleEvents=[];
    for(const d of data.loanDisbursements??[])cycleEvents.push({id:'canonical-loan:'+d.loanId+':'+d.meetingId,type:'LOAN_DISBURSEMENT',session:Number(d.session??1),loanId:String(d.loanId),memberId:String(d.memberId??''),amount:Number(d.amount??0),fund:'CLASSIC'});
    for(const d of data.repayments??[])cycleEvents.push({id:'canonical-principal:'+d.loanId+':'+d.meetingId,type:'LOAN_PRINCIPAL_REPAYMENT',session:Number((data.meetings??[]).find(m=>m.id===d.meetingId)?.session??1),loanId:String(d.loanId),memberId:String(d.memberId??''),amount:Number(d.amount??0)});
    for(const d of data.interestReceipts??[])cycleEvents.push({id:'canonical-interest:'+d.loanId+':'+d.meetingId,type:'LOAN_INTEREST_RECEIPT',session:Number((data.meetings??[]).find(m=>m.id===d.meetingId)?.session??1),loanId:String(d.loanId),memberId:String(d.memberId??''),amount:Number(d.amount??0),fund:'CLASSIC'});
    events.splice(0,events.length,...cycleEvents,...events.filter(e=>!String(e.id).startsWith('canonical-')));
    const recovered=Number(data.totals?.recoveredInterest??0),pool=document.getElementById('yieldInterestPool');
    if(pool&&(forcePool||!Number(pool.dataset.userEdited))){pool.value=String(recovered);pool.dataset.canonicalValue=String(recovered);}
    renderDeposits();renderEvents();renderCanonicalSummary(data);await renderInterestEvolution(data);
    if(autoSyncStatus)autoSyncStatus.textContent='Actualisé automatiquement · '+new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date())+' · source '+String(data.source??'canonique');
  };
  document.getElementById('yieldInterestPool')?.addEventListener('input',e=>{e.currentTarget.dataset.userEdited='1';});
  const policyFieldIds=['yieldEligibilityPolicy','yieldClassicShare','yieldSchoolShare','yieldBorrowerShare','yieldOfficeShare','yieldReserveShare','yieldBorrowerWeightMode','yieldEligibleThrough','yieldEligibleThroughSchool','yieldPoolingMode','yieldResidualPolicy'];
  for(const id of policyFieldIds){const node=document.getElementById(id);for(const type of ['input','change'])node?.addEventListener(type,()=>{node.dataset.userEdited='1';});}
  document.getElementById('yieldPolicySaveBtn')?.addEventListener('click',()=>void(async()=>{try{
    if(!isManager())throw new Error('FORBIDDEN_SCOPE');checkShares();
    const data={
      eligibilityPolicy:value('yieldEligibilityPolicy')||'ALL_DEPOSITS',
      classicShareBasisPoints:bps(number('yieldClassicShare')),schoolShareBasisPoints:bps(number('yieldSchoolShare')),borrowerShareBasisPoints:bps(number('yieldBorrowerShare')),
      officeShareBasisPoints:bps(number('yieldOfficeShare')),reserveShareBasisPoints:bps(number('yieldReserveShare')),borrowerWeightMode:value('yieldBorrowerWeightMode')||'VOLUME_TIME_INTEREST',
      eligibleThroughClassic:number('yieldEligibleThrough')||number('yieldEndSession')||12,eligibleThroughSchool:number('yieldEligibleThroughSchool')||number('yieldEndSession')||12,
      poolingMode:value('yieldPoolingMode')||'POOLED',residualPolicy:value('yieldResidualPolicy')||'TIME_WEIGHTED'
    };
    if(!['ALL_DEPOSITS','LOAN_SESSION_GATE'].includes(data.eligibilityPolicy))throw new Error('INVALID_SAVINGS_ELIGIBILITY_POLICY');
    const existingId=String(canonicalData?.distributionPolicy?.recordId??'');
    const saved=existingId?await app.updateWorkspaceRecord(existingId,{title:'Politique de répartition des intérêts',summary:'Clé et éligibilité officielles du groupe',status:'ACTIVE',tags:['savings-yield-policy','group-rule'],data}):await app.createWorkspaceRecord({moduleId:'FINANCE.SAVINGS_YIELD',title:'Politique de répartition des intérêts',summary:'Clé et éligibilité officielles du groupe',status:'ACTIVE',tags:['savings-yield-policy','group-rule'],data});
    if(canonicalData)canonicalData.distributionPolicy={...data,recordId:saved.id,updatedAt:saved.updatedAt};
    for(const id of policyFieldIds)delete document.getElementById(id)?.dataset.userEdited;
    const status=document.getElementById('yieldPolicyStatus');if(status)status.textContent='Politique enregistrée · '+[number('yieldClassicShare'),number('yieldSchoolShare'),number('yieldBorrowerShare'),number('yieldOfficeShare'),number('yieldReserveShare')].join('/')+' % · '+(data.eligibilityPolicy==='LOAN_SESSION_GATE'?'séances avec prêt':'tous dépôts éligibles dans la fenêtre');
    if(canonicalData)await renderInterestEvolution(canonicalData);
    notify('Politique de répartition enregistrée. Elle ne crée aucune écriture de distribution tant que la clôture n’est pas validée.');
  }catch(err){showError(err);}})());

  const checkShares=()=>{
    const shares=number('yieldClassicShare')+number('yieldSchoolShare')+number('yieldBorrowerShare')+number('yieldOfficeShare')+number('yieldReserveShare');
    if(Math.abs(shares-100)>.0001)throw new Error('Les parts Épargne classique + Épargne scolaire + Emprunteurs + Bureau + Réserve doivent totaliser 100 %.');
  };
  const renderMembers=(data,title)=>{
    result.replaceChildren();result.append(el('h3',title),el('p','Enveloppe effectivement distribuée : '+fmt(data.distributedInterest??data.distributedToSavers??0),'truth-notice'));
    for(const row of data.members??[]){
      const member=getMembers().find(x=>x.id===row.memberId),card=el('article',undefined,'item');
      card.append(el('strong',member?.displayName??row.memberId),el('p','Principal : '+fmt(row.principal)+' · poids/exposition : '+Math.round(row.weightedScore).toLocaleString('fr-FR')),el('span','Gain : '+fmt(row.interest),'pill'));result.append(card);
    }
  };

  form.addEventListener('submit',e=>{e.preventDefault();try{
    const memberId=value('yieldDepositMember'),amount=number('yieldDepositAmount'),periodKey=value('yieldDepositPeriod'),fund=value('yieldDepositFund')||'CLASSIC',session=number('yieldDepositSession')||monthSession.get(periodKey)||1;
    if(!memberId||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(session)||session<=0)throw new Error('INVALID_SAVINGS_DEPOSIT');
    deposits.push({id:'yield-ui-'+(++seq),memberId,amount,periodKey,fund,session});document.getElementById('yieldDepositAmount').value='';renderDeposits();
  }catch(err){showError(err);}});

  eventForm?.addEventListener('submit',e=>{e.preventDefault();try{
    const type=value('yieldEventType'),session=number('yieldEventSession'),loanId=value('yieldEventLoanId'),memberId=value('yieldEventMember'),fund=value('yieldEventFund')||'CLASSIC',amount=number('yieldEventAmount');
    if(!loanId||!Number.isSafeInteger(session)||session<=0||!Number.isSafeInteger(amount)||amount<=0)throw new Error('INVALID_SAVINGS_EVENT');
    const event={id:'yield-event-'+(++eventSeq),type,session,loanId,memberId,amount};if(type!=='LOAN_PRINCIPAL_REPAYMENT')event.fund=fund;events.push(event);
    document.getElementById('yieldEventAmount').value='';renderEvents();
  }catch(err){showError(err);}});

  document.getElementById('yieldWorkbookBtn')?.addEventListener('click',()=>void(async()=>{try{
    if(!isManager())throw new Error('FORBIDDEN_SCOPE');checkShares();
    const eligible=officialEligibleDeposits(deposits,canonicalData,Infinity);
    const data=await app.previewWorkbookSavingsYield({
      realizedInterestPool:number('yieldInterestPool'),bureauShareBasisPoints:bps(number('yieldOfficeShare')+number('yieldReserveShare')+number('yieldBorrowerShare')),
      deposits:eligible.map(({session,...d})=>d),
      funds:[
        {fund:'CLASSIC',shareBasisPoints:bps(number('yieldClassicShare')),eligiblePeriods:eligiblePeriods(coefficients()),highestCoefficient:number('yieldHighestCoefficient'),coefficients:coefficients()},
        {fund:'SCHOOL',shareBasisPoints:bps(number('yieldSchoolShare')),eligiblePeriods:eligiblePeriods(schoolCoefficients()),highestCoefficient:number('yieldHighestCoefficientSchool'),coefficients:schoolCoefficients()}
      ]
    });
    result.replaceChildren();result.append(el('h3','Reproduction du moteur historique'),el('p','Pool choisi : '+fmt(data.realizedInterestPool)+' · Retenue hors épargnants (Bureau + Réserve + prime emprunteurs) : '+fmt(data.bureauIndemnity)+' · Épargnants : '+fmt(data.distributedToSavers),'truth-notice'));
    result.append(el('p',data.algebraicFinding,'hint'));
    for(const fund of data.funds){
      const box=el('article',undefined,'item');box.append(el('strong',fund.fund==='CLASSIC'?'Épargne classique':'Épargne scolaire'),el('p','Principal annuel : '+fmt(fund.totalPrincipal)+' · Pool : '+fmt(fund.allocatedPool)),el('p','Taux général : '+fund.generalRatePercent.toFixed(6)+' % · taux provisoire : '+fund.provisionalBaseRate.toFixed(6)+' · total provisoire : '+fund.provisionalTotal.toFixed(2)+' · ratio final : '+fund.normalizationRatio.toFixed(6),'hint'));
      for(const row of fund.members){const member=getMembers().find(x=>x.id===row.memberId);box.append(el('p',(member?.displayName??row.memberId)+' → '+fmt(row.interest)));}
      result.append(box);
    }
    await appendBorrowerReward(canonicalData);
    await app.saveExerciseYieldDraft('WORKBOOK_LEGACY',data);
    notify('Moteur Excel reproduit sans comptabilisation · répartition mémorisée pour la clôture.');
  }catch(err){showError(err);}})());

  const saverPool=()=>{
    checkShares();const parts=splitFor(number('yieldInterestPool'));return parts.CLASSIC+parts.SCHOOL;
  };
  const fundPool=(fund)=>{
    checkShares();return splitFor(number('yieldInterestPool'))[fund];
  };
  const renderComparison=(title,sections)=>{
    result.replaceChildren();result.append(el('h3',title));
    for(const s of sections){
      const box=el('article',undefined,'item');box.append(el('strong',s.title));
      if(s.note)box.append(el('p',s.note,'hint'));
      for(const row of s.rows??[])box.append(el('p',row));
      result.append(box);
    }
  };
  const loanCycles=()=>{
    const by=new Map();
    for(const event of events){
      const row=by.get(event.loanId)??{loanId:event.loanId,memberId:event.memberId??'',principal:0,realizedInterest:0,principalRepaid:0,disbursedSession:Infinity,repaidSession:undefined,sourceFund:'CLASSIC'};
      if(event.memberId)row.memberId=event.memberId;
      if(event.type==='LOAN_DISBURSEMENT'){row.principal+=event.amount;row.disbursedSession=Math.min(row.disbursedSession,event.session);row.sourceFund=event.fund??row.sourceFund;}
      if(event.type==='LOAN_INTEREST_RECEIPT')row.realizedInterest+=event.amount;
      if(event.type==='LOAN_PRINCIPAL_REPAYMENT'){row.principalRepaid+=event.amount;row.repaidSession=Math.max(row.repaidSession??0,event.session);}
      by.set(event.loanId,row);
    }
    return [...by.values()].filter(x=>x.principal>0).map(x=>({
      loanId:x.loanId,memberId:x.memberId,principal:x.principal,realizedInterest:x.realizedInterest,disbursedSession:x.disbursedSession,
      repaidSession:x.principalRepaid>=x.principal&&!canonicalData?.loanDebts?.some(d=>d.loanId===x.loanId&&(Number(d.principal)>0||Number(d.interest)>0))?x.repaidSession:undefined,sourceFund:x.sourceFund,
      eligibleFunds:value('yieldPoolingMode')==='CUSTOM_MATRIX'?[x.sourceFund]:undefined
    }));
  };

  document.getElementById('yieldCapitalTimeBtn')?.addEventListener('click',()=>void(async()=>{try{
    if(!isManager())throw new Error('FORBIDDEN_SCOPE');checkShares();
    const endSession=number('yieldEndSession'),timeExponent=number('yield-timeExponent')||1,amountPower=number('yieldAmountPowerFair')||1;
    const sections=[],yieldDrafts=[];
    for(const fund of ['CLASSIC','SCHOOL']){
      const fundDeposits=officialEligibleDeposits(deposits,canonicalData,Infinity).filter(d=>d.fund===fund);
      if(!fundDeposits.length)continue;
      const eligibleThroughSession=number(fund==='SCHOOL'?'yieldEligibleThroughSchool':'yieldEligibleThrough')||endSession;
      const data=await app.previewCapitalTimeYield({interestPool:fundPool(fund),deposits:fundDeposits.map(d=>({id:d.id,memberId:d.memberId,amount:d.amount,session:d.session,fund:d.fund,periodKey:d.periodKey})),policy:{endSession,eligibleThroughSession,timeExponent,amountPower}});
      yieldDrafts.push({fund,data});
      sections.push({title:fund==='CLASSIC'?'Épargne classique — Capital × Temps':'Épargne scolaire — Capital × Temps',note:'α='+timeExponent+' · β='+amountPower+' · fin éligibilité séance '+eligibleThroughSession,rows:data.members.map(row=>{const member=getMembers().find(x=>x.id===row.memberId);return (member?.displayName??row.memberId)+' → '+fmt(row.interest);})});
    }
    renderComparison('Interest Fairness Lab — Capital × Temps',sections);
    await appendBorrowerReward(canonicalData);
    await app.saveExerciseYieldDraft('CAPITAL_TIME',{funds:yieldDrafts});
    notify('Simulation Capital × Temps recalculée · répartition mémorisée pour la clôture.');
  }catch(err){showError(err);}})());

  document.getElementById('yieldProductiveBtn')?.addEventListener('click',()=>void(async()=>{try{
    if(!isManager())throw new Error('FORBIDDEN_SCOPE');checkShares();
    const poolingMode=value('yieldPoolingMode')||'POOLED',residualPolicy=value('yieldResidualPolicy')||'TIME_WEIGHTED';
    const classicResidual=bps(number('yieldResidualClassicShare')),schoolResidual=10000-classicResidual;
    const data=await app.previewAttributedProductiveYield({
      realizedInterestPool:number('yieldInterestPool'),
      deposits:officialEligibleDeposits(deposits,canonicalData,Infinity).map(d=>({id:d.id,memberId:d.memberId,amount:d.amount,session:d.session,fund:d.fund,periodKey:d.periodKey})),
      loans:loanCycles(),
      policy:{
        officeShareBasisPoints:bps(number('yieldOfficeShare')+number('yieldReserveShare')+number('yieldBorrowerShare')),poolingMode,allocationMethod:'PRO_RATA_AVAILABLE',residualPolicy,
        residualFundSharesBasisPoints:residualPolicy==='FIXED_FUND_SPLIT'?{CLASSIC:classicResidual,SCHOOL:schoolResidual}:undefined,
        endSession:number('yieldEndSession'),eligibleThroughSession:number('yieldEligibleThrough')||number('yieldEndSession'),
        timeExponent:number('yieldTimeExponent')||1,amountPower:number('yieldAmountPowerFair')||1
      }
    });
    renderMembers(data,'Capital productif attribué / hybride');
    result.prepend(el('p','Pool épargnants : '+fmt(data.saverPool)+' · intérêts à causalité prouvée : '+fmt(data.evidencedGrossInterest)+' · résidu : '+fmt(data.residualGrossInterest)+' · non alloué : '+fmt(data.unallocatedSaverInterest),'truth-notice'));
    for(const line of data.explanation??[])result.append(el('p',line,'hint'));
    for(const warning of data.warnings??[])result.append(el('p','À examiner : '+warning,'truth-notice'));
    await appendBorrowerReward(canonicalData);
    await app.saveExerciseYieldDraft('ATTRIBUTED_PRODUCTIVE',data);
    notify('Simulation productive attribuée recalculée · répartition mémorisée pour la clôture.');
  }catch(err){showError(err);}})());

  document.getElementById('yieldDoctorBtn')?.addEventListener('click',()=>void(async()=>{try{
    if(!isManager())throw new Error('FORBIDDEN_SCOPE');
    const cycles=loanCycles(),evidenced=cycles.reduce((n,x)=>n+x.realizedInterest,0),pool=number('yieldInterestPool');
    const data=await app.savingsYieldDoctor({
      realizedInterestPool:pool,evidencedInterest:evidenced,residualInterest:Math.max(0,pool-evidenced),
      poolingMode:value('yieldPoolingMode'),fixedFundSharesBasisPoints:{CLASSIC:bps(number('yieldClassicShare')),SCHOOL:bps(number('yieldSchoolShare'))},
      classicPrincipal:deposits.filter(x=>x.fund==='CLASSIC').reduce((n,x)=>n+x.amount,0),schoolPrincipal:deposits.filter(x=>x.fund==='SCHOOL').reduce((n,x)=>n+x.amount,0),
      schoolLoanEvidence:cycles.some(x=>x.sourceFund==='SCHOOL'),earlyDepositPriority:true,coefficients:Object.values(coefficients())
    });
    result.replaceChildren(el('h3','Group Doctor — diagnostic de la politique Épargne'));
    for(const finding of data.findings??[]){const card=el('article',undefined,'item');card.append(el('strong',finding.titleFr),el('span',finding.severity,'pill'),el('p',finding.detailFr),el('p','Action proposée : '+finding.actionFr,'hint'));result.append(card);}
    notify('Diagnostic Group Doctor généré sans modification financière.');
  }catch(err){showError(err);}})());

  document.getElementById('yieldPreviewBtn')?.addEventListener('click',()=>void(async()=>{try{
    if(!isManager())throw new Error('FORBIDDEN_SCOPE');
    checkShares();const eligible=officialEligibleDeposits(deposits,canonicalData,Infinity);
    const data=await app.previewSavingsYield({interestPool:saverPool(),deposits:eligible.map(({fund,session,...d})=>d),coefficients:coefficients(),mode:value('yieldMode')||'EXACT_WEIGHTED_DEPOSITS',amountPower:number('yieldAmountPower')||0.75});
    renderMembers(data,'Ancien moteur simplifié');
    await appendBorrowerReward(canonicalData);
    await app.saveExerciseYieldDraft('WEIGHTED_DEPOSITS',data);
    notify('Répartition mémorisée pour la clôture de l’exercice.');
  }catch(err){showError(err);}})());

  period?.addEventListener('change',()=>{const s=document.getElementById('yieldDepositSession');if(s)s.value=String(monthSession.get(period.value)??1);});
  const financeVisible=()=>document.getElementById('view-finance')?.classList.contains('active')===true;
  let canonicalDirty=true;
  const scheduleCanonicalRefresh=()=>{canonicalDirty=true;if(!isManager()||!financeVisible())return;if(canonicalRefreshTimer)clearTimeout(canonicalRefreshTimer);canonicalRefreshTimer=setTimeout(()=>{void loadCanonical(false).then(()=>{canonicalDirty=false;}).catch(showError);},1500);};
  window.addEventListener('eco:context-changed',()=>{
    loadNumber++;canonicalDirty=true;canonicalLoaded=false;policyHydratedGroup='';canonicalData=null;
    clearTimeout(canonicalRefreshTimer);
    deposits.splice(0);events.splice(0);depositPage=0;depositMemberFilter='ALL';depositFundFilter='ALL';
    for(const n of [root,result,eventRoot,canonicalSummary,canonicalTables,healthSummary,interestEvolution,autoSyncStatus,document.getElementById('yieldPolicyStatus')])n?.replaceChildren();
    for(const id of [...policyFieldIds,'yieldInterestPool']){const node=document.getElementById(id);if(!node)continue;delete node.dataset.userEdited;delete node.dataset.canonicalValue;if(node.tagName==='INPUT')node.value=node.defaultValue;}
  });
  window.addEventListener('eco:financial-data-changed',scheduleCanonicalRefresh);
  window.addEventListener('eco:financial-live-update',scheduleCanonicalRefresh);
  window.addEventListener('eco:live-event',event=>{const e=event instanceof CustomEvent?event.detail:undefined;if(e?.type==='RULE_UPDATE'&&e?.payload?.kind==='SAVINGS_DISTRIBUTION_POLICY'){policyHydratedGroup='';scheduleCanonicalRefresh();}});
  window.addEventListener('eco:view-changed',event=>{if(event instanceof CustomEvent&&event.detail?.view==='finance'&&isManager()&&(!canonicalLoaded||canonicalDirty)){void loadCanonical(false).then(()=>{canonicalDirty=false;}).catch(showError);}});
  renderDeposits();renderEvents();populateMembers();
  if(financeVisible()&&isManager())void loadCanonical(false).then(()=>{canonicalDirty=false;}).catch(()=>{});
  return{refresh:async()=>{populateMembers();if(financeVisible()&&isManager()&&(!canonicalLoaded||canonicalDirty)){await loadCanonical(false).then(()=>{canonicalDirty=false;}).catch(()=>{});}}};
}
