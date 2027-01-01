// A private what-if, always in whole francs. No ledger, outbox or Live write.
const money=n=>Number.isSafeInteger(n)&&n>=0;
export function parseFrancs(raw){
  const s=String(raw??'').trim();
  if(!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)$/.test(s))return null;
  const n=Number(s.replace(/\s/g,''));return money(n)?n:null;
}
export function planLine(row){
  const {position:p,current,history=[]}=row;
  let cap=Number.MAX_SAFE_INTEGER-current,priority=3,reason='manual',due=0;
  const block=reason=>({...row,reason,limit:0,wanted:0,priority:9,blocked:true});
  if(row.pending||!money(current))return block('review');
  if(row.kind==='REPAYMENT'){
    if(p?.kind!=='REPAYMENT'||!money(p.maximumPayment)||!money(p.totalDue))return block('unknown');
    cap=Math.min(cap,p.maximumPayment,p.totalDue);due=cap;priority=1;reason='loan';
  }else if(row.kind==='TONTINE'){
    if(p?.kind!=='TONTINE'||!p.applies)return block('unknown');
    if(!p.eligible)return block('excluded');
    if(!p.configured||!money(p.remainingDue)||!money(p.maximumWithoutAdvance))return block('unknown');
    cap=Math.min(cap,p.remainingDue,Math.max(0,p.maximumWithoutAdvance-current));due=cap;
    priority=p.arrearsBefore>current?0:2;reason=priority===0?'arrears':'turn';
  }else if(row.kind!=='CONTRIBUTION')return block('excluded');
  if(row.kind==='CONTRIBUTION'&&row.advice){
    const a=row.advice,review=a.state==='REVIEW'||!money(a.amount);
    return {...row,reason:review?'exception':a.state==='FINAL'?'deadline':'minimum',limit:cap,priority:review?4:2+a.priority/1000,
      wanted:review?0:Math.min(a.amount,cap),habit:0};
  }
  if(!cap)return block('covered');
  // A missed meeting counts as zero. A single prior entry never sets a habit.
  const previous=history.slice(-3);
  let habit=0;
  if(previous.length>=2&&previous.every(money)){
    const sorted=previous.slice().sort((a,b)=>a-b);
    habit=Math.max(0,sorted[Math.floor((sorted.length-1)/2)]-current);
  }
  if(habit&&!due)reason='habit';
  return {...row,limit:cap,reason,priority,habit:Math.min(habit,cap),wanted:Math.min(due||habit,cap)};
}
export function allocateEnvelope(amount,lines,mode='due'){
  if(!money(amount))throw Error('INVALID_ENVELOPE');
  const values=lines.map(()=>0);let left=amount,loanUsed=false;
  const byRank=lines.map((line,index)=>({line,index})).sort((a,b)=>a.line.priority-b.line.priority||a.index-b.index);
  for(const {line,index} of byRank){
    if(line.blocked||!left||(line.kind==='REPAYMENT'&&loanUsed))continue;
    const part=Math.min(left,mode==='habit'?line.habit:line.wanted);
    if(!money(part))throw Error('INVALID_PROPOSAL');
    if(line.kind==='REPAYMENT'&&part)loanUsed=true;
    left-=part;values[index]=part;
  }
  return {values,left};
}
export function reviewEnvelope(amount,lines,values){
  if(!money(amount)||!amount||values.length!==lines.length)return {error:'amount'};
  let left=amount,loanUsed=false;const changes=[];
  for(const [i,row] of lines.entries()){
    const n=values[i];if(!money(n))return {error:'integer'};
    if(!n)continue;
    if(row.blocked||n>row.limit||!money(row.current+n))return {error:'limit',row};
    if(row.kind==='REPAYMENT'){if(loanUsed)return {error:'duplicateLoan'};loanUsed=true;}
    if(n>left)return {error:'over'};
    left-=n;changes.push({...row,delta:n,target:row.current+n});
  }
  return {left,changes};
}

export function openEnvelope({name,meeting,focus,proposal,tx:t,fmt,load,isCurrent,prepare,notify}){
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
  document.getElementById('ecoMemberEnvelope')?.close();
  const dialog=el('dialog');dialog.id='ecoMemberEnvelope';dialog.setAttribute('aria-labelledby','ecoEnvelopeTitle');
  const header=el('header'),title=el('h2',name);title.id='ecoEnvelopeTitle';
  const close=()=>dialog.close();
  header.append(title,button(t('Fermer','Close'),close));
  const info=el('section',t('Lecture du dossier…','Reading records…'),'eco-envelope-position');
  info.setAttribute('aria-live','polite');
  const body=el('section');dialog.append(header,el('p',meeting,'hint'),info,body);
  document.body.append(dialog);
  const events=['eco:context-changed','eco:navigation-leaving','eco:view-changed'];
  for(const event of events)window.addEventListener(event,close);
  dialog.onclose=()=>{for(const event of events)window.removeEventListener(event,close);dialog.remove();};
  dialog.showModal();
  const alive=()=>{if(!dialog.open)return false;if(!isCurrent()){close();return false;}return true;};
  const render=async()=>{
    const data=await load();
    if(!alive())return;
    info.replaceChildren();
    const {debt,rows,local}=data;
    info.append(el('strong',local?t('Dernière situation connue sur cet appareil','Last known position on this device'):t('Situation du membre','Member position')));
    if(debt){
      const {principal,interest,other,next}=debt;
      info.append(el('p',t('Capital restant ','Outstanding principal ')+fmt(principal)+' · '+t('Intérêts dus ','Interest due ')+fmt(interest)));
      info.append(el('p',t('Autres impayés ','Other arrears ')+(other==null?t('à vérifier','to verify'):fmt(other))+' · '+t('Prochain intérêt estimé, hors dette ','Estimated next interest, excluded ')+(next==null?'—':fmt(next))));
    }else info.append(el('p',t('Dette à vérifier. Les données manquantes ne valent pas zéro.','Debt unavailable. Missing records do not count as zero.')));
    const lines=rows.map(planLine);
    for(const row of lines.filter(r=>r.advice)){
      const a=row.advice;
      info.append(el('p',row.name+' · '+a.reference+' · '+(a.state==='REVIEW'?t('Vérification nécessaire, aucune proposition automatique','Review required, no automatic suggestion'):
       t('Suggestion du règlement ','Rules suggest ')+fmt(a.amount)+(a.balance!=null?t(' · Reste sur objectif ',' · Remaining to target ')+fmt(a.balance):''))));
    }
    const reasons={
      exception:t('Exception ou historique à vérifier','Review exception or history'),deadline:t('Solde à l’échéance','Balance at deadline'),minimum:t('Minimum restant','Remaining minimum'),
      manual:t('À votre choix','Your choice'),review:t('Saisie à vérifier','Entry under review'),covered:t('Déjà couvert','Already covered'),
      unknown:t('Position à vérifier','Position unavailable'),loan:t('Remboursement possible','Repayment available'),excluded:t('Hors participation','Not enrolled'),
      turn:t('Reste à cotiser','Contribution due'),arrears:t('Cotisation et arriérés','Contribution and arrears'),habit:t('Selon les dernières séances','Recent pattern')
    };
    if(!lines.length){body.append(el('p',t('Aucune entrée en espèces disponible.','No eligible cash receipts.')));return;}
    const amount=el('input');amount.id='ecoEnvelopeTotal';amount.inputMode='numeric';amount.placeholder='6 000';amount.autocomplete='off';
    const label=el('label',t('Nouveau montant remis, en F CFA','New cash received, in XAF'));label.append(amount);
    const tools=el('div',null,'actions'),table=el('div',null,'eco-envelope-lines');
    const note=el('p',t('Simulation privée. Les montants s’ajoutent aux saisies existantes. Aucune retenue automatique.','Private simulation. Amounts are added to existing entries. No automatic deduction.'),'hint');
    const receipt=el('output'),action=button(t('Préparer les cellules','Prepare cells'),()=>{},'primary');
    receipt.setAttribute('aria-live','polite');
    const foot=el('footer');foot.append(receipt,action);
    const errors={amount:t('Indiquez le montant remis.','Enter cash received.'),integer:t('Saisissez des francs entiers positifs ou zéro.','Use non-negative whole francs.'),
      limit:t('Limite dépassée','Limit exceeded'),duplicateLoan:t('Choisissez une seule rubrique de remboursement.','Use only one repayment category.'),
      over:t('La répartition dépasse le montant remis.','Allocated amount exceeds cash received.')};
    const fields=lines.map(row=>{
      const line=el('label',null,'eco-envelope-line'),desc=el('span'),preview=el('small');
      desc.append(el('b',row.name),el('small',reasons[row.reason]+(row.advice?' · '+row.advice.reference+(row.advice.state==='REVIEW'?'':' · '+fmt(row.wanted)):!row.blocked&&row.priority<3?' · '+fmt(row.limit):row.habit?' · +'+fmt(row.habit):'')),preview);
      const input=el('input');input.inputMode='numeric';input.autocomplete='off';input.value='0';input.disabled=Boolean(row.blocked);input.setAttribute('aria-label',t('Ajouter à ','Add to ')+row.name);
      line.append(desc,input);table.append(line);return {input,preview};
    });
    const refresh=()=>{
      const total=parseFrancs(amount.value),numbers=fields.map(f=>parseFrancs(f.input.value||'0'));
      const result=reviewEnvelope(total,lines,numbers);
      fields.forEach(({input,preview},i)=>{
        const n=numbers[i],row=lines[i],valid=money(n)&&n<=row.limit;
        input.setAttribute('aria-invalid',String(!valid));
        preview.textContent=money(row.current)?fmt(row.current)+(valid&&n?' → '+fmt(row.current+n):''):'—';
      });
      receipt.textContent=result.error?errors[result.error]+(result.row?' · '+result.row.name:''):t('Réparti ','Allocated ')+fmt(total-result.left)+' · '+t('Reste à affecter ','Unallocated ')+fmt(result.left);
      action.disabled=Boolean(result.error||!result.changes?.length);
      return result;
    };
    const suggest=mode=>{
      const n=parseFrancs(amount.value);
      if(!n){amount.focus();refresh();return;}
      const {values}=allocateEnvelope(n,lines,mode);
      fields.forEach((f,i)=>{f.input.value=String(values[i]);});refresh();
    };
    tools.append(button(t('Priorités','Priorities'),()=>suggest('due')),button(t('Habitudes','Usual amounts'),()=>suggest('habit')),button(t('Tout effacer','Clear all'),()=>{fields.forEach(f=>{f.input.value='0';});refresh();}));
    amount.oninput=refresh;for(const {input} of fields)input.oninput=refresh;
    action.onclick=async()=>{
      if(!alive())return;
      const r=refresh();if(r.error||!r.changes?.length)return;
      action.disabled=true;
      try{
        if(!await prepare(r.changes)){if(alive()){receipt.textContent=t('Situation modifiée ou saisie en cours. Fermez et vérifiez la feuille.','Position changed or another edit is in progress. Close and review the sheet.');}return;}
        close();notify(t('Brouillons préparés. Vérifiez chaque cellule puis validez avec ✓.','Drafts prepared. Review each cell and confirm with ✓.')+(r.left?t(' Reste à affecter ',' Unallocated ')+fmt(r.left):''));
      }catch{if(alive())receipt.textContent=t('Vérifiez la feuille avant de reprendre.','Check the sheet before continuing.');}
    };
    body.append(label,tools,note,table,el('p',t('Priorités propose d’abord les arriérés de tontine, puis le remboursement, le tour et les habitudes. Habitudes utilise jusqu’à trois séances passées. Vous pouvez tout modifier ou laisser un reste. Seul le ✓ de chaque cellule valide une saisie.','Priorities suggests rotation arrears, repayment, the current turn and usual contributions. Usual amounts uses up to three previous meetings. Adjust any line or leave some cash unallocated. Only ✓ on each cell records an entry.'),'hint'),foot);
    if(proposal){
      amount.value=String(proposal.total);
      const wanted=new Map(proposal.entries.map(x=>[x.rubricId,x.amount]));
      for(const [i,line] of lines.entries()){
        if(!line.blocked&&wanted.has(line.id)){fields[i].input.value=String(wanted.get(line.id));wanted.delete(line.id)}
      }
      note.textContent=t('Prévision à vérifier avec le membre. Les montants sont ajoutés aux saisies déjà présentes.','Check this plan with the member. Amounts are added to existing entries.')+
        (wanted.size?t(' Certaines rubriques sont indisponibles. Contrôlez le reste à affecter.',' Some categories are unavailable. Check the unallocated balance.'):'');
      if(proposal.claim)action.textContent=t('Signaler l’examen et préparer','Mark reviewed and prepare');
    }
    refresh();if(focus==='amount')amount.focus({preventScroll:true});
  };
  render().catch(()=>{if(alive())info.textContent=t('Situation indisponible. Conservez vos saisies actuelles.','Position unavailable. Keep your current entries.');});
}

export function envelopeDebt(data,id){
  if(!Array.isArray(data?.loanDebts)||!data.members?.some(m=>m.id===id))return null;
  const loans=data.loanDebts.filter(r=>r.memberId===id),other=data.otherDebts?.filter(r=>r.memberId===id);
  const sum=(rows,k)=>{
    if(!rows||rows.some(r=>!money(r[k])))return null;
    const n=rows.reduce((n,r)=>n+r[k],0);return money(n)?n:null;
  };
  const principal=sum(loans,'principal'),interest=sum(loans,'interest');
  if(principal==null||interest==null)return null;
  return {principal,interest,other:sum(other,'amount'),next:sum(loans,'nextInterestProjected')};
}
