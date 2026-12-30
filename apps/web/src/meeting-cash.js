// Read only. The account ids are resolved by Ledger on the server, never guessed from a receipt.
export function meetingCash(meeting, ledger) {
  if (!meeting?.id || !Array.isArray(ledger?.cashAccountIds) || !Array.isArray(ledger.entries)) return null;
  const start=Date.parse(meeting.openedAt), end=meeting.closedAt ? Date.parse(meeting.closedAt) : Infinity;
  if (!Number.isFinite(start) || !(end>=start)) return null;
  const cash=new Set(ledger.cashAccountIds), seen=new Set();
  const report={opening:0,inflow:0,outflow:0,other:0,late:0,items:[],later:[],pending:0};
  const rows=ledger.entries.filter(e=>e.currency==='XAF');
  if(rows.length!==ledger.postedCount || (rows.length&&!cash.size))return null;
  let posted=0;
  for (const e of rows) {
    if (e.groupId!==meeting.groupId || e.tenantId!==meeting.tenantId || !e.id || seen.has(e.id)) return null;
    seen.add(e.id);
    const at=Date.parse(e.createdAt);
    if (!Number.isFinite(at)) return null;
    const amount=e.lines.reduce((n,line)=>cash.has(line.accountId)?n+line.debit-line.credit:n,0);
    if (!Number.isSafeInteger(amount)||!Number.isSafeInteger(posted+=amount)) return null;
    if (!amount) continue;
    const own=e.meetingId===meeting.id;
    const movement={at,amount,own,code:e.descriptionCode,id:e.id,reversal:Boolean(e.reversalOfEntryId)};
    if(at<start){report.opening+=amount;continue;}
    if(at>end){if(own){report.late+=amount;report.later.push(movement);}continue;}
    if(!own)report.other+=amount;
    else if(amount>0)report.inflow+=amount;
    else report.outflow-=amount;
    report.items.push(movement);
  }
  if(posted!==ledger.postedCash)return null;
  report.closing=report.opening+report.inflow-report.outflow+report.other;
  if(![report.opening,report.inflow,report.outflow,report.other,report.late,report.closing].every(Number.isSafeInteger))return null;
  report.meetingTitle=meeting.title??'';
  report.closedAt=meeting.closedAt??null;
  report.net=report.inflow-report.outflow;
  report.variation=report.closing-report.opening;
  if(!Number.isSafeInteger(report.net)||!Number.isSafeInteger(report.variation))return null;
  report.pending=(ledger.receipts??[]).filter(x=>x.localPending&&x.meetingId===meeting.id).length;
  report.items.sort((a,b)=>a.at-b.at);report.later.sort((a,b)=>a.at-b.at);
  return report;
}

const line=(el,k,v)=>{const row=el('div',undefined,'eco-cash-line');row.append(el('span',k),el('strong',v));return row;};
export function cashDetails(report,latest,{el,t,money},opened=false){
  const root=el('details',undefined,'eco-cash-report');
  root.open=opened;
  root.append(el('summary',t('État détaillé de la caisse','Detailed cash statement')));
  if(!report){root.append(el('p',t('Journal incomplet. Synchronisez le groupe avant de vérifier la caisse.','Incomplete journal. Sync the group to check cash.')));return root;}
  const r=report;
  const list=el('div',undefined,'eco-cash-metrics');
  for(const [name,amount] of [[t('Solde initial','Opening cash'),r.opening],[t('Recettes','Inflows'),r.inflow],[t('Dépenses','Outflows'),r.outflow],[t('Solde en caisse','Closing cash'),r.closing]]){
    const item=el('div');item.append(el('span',name),el('strong',money(amount)));list.append(item);
  }
  root.append(list);
  const explain=el('details',undefined,'eco-cash-proof');
  explain.append(el('summary',t('Pourquoi la caisse a changé','Why the cash balance changed')));
  const signed=v=>(v>0?'+':'')+money(v);
  explain.append(line(el,t('Variation due à la séance','Change from this meeting'),signed(r.net)));
  if(r.other)explain.append(line(el,t('Activité simultanée','Other activity'),signed(r.other)));
  explain.append(line(el,t('Variation générale','Overall change'),signed(r.variation)));
  explain.append(el('p',money(r.opening)+' + '+money(r.inflow)+' − '+money(r.outflow)+(r.other?' '+signed(r.other):'')+' = '+money(r.closing),'hint'));
  root.append(explain);
  if(r.other)root.append(line(el,t('Autres mouvements du groupe pendant cette période','Other concurrent group activity'),money(r.other)));
  const counted=latest?.snapshot?.countedClosing;
  if(Number.isSafeInteger(counted)){
    root.append(line(el,t('Espèces comptées','Counted cash'),money(counted)),line(el,t('Écart avec le journal','Difference from journal'),money(counted-r.closing)));
  }else root.append(el('p',t('Comptage physique à renseigner dans Récap et caisse.','Physical count pending in Recap and cashbox.'),'hint'));
  const labels={LEDGER_CASH_CONTRIBUTION:t('Cotisation','Contribution'),LEDGER_TONTINE_BENEFIT:t('Pot remis','Pot paid'),LEDGER_LOAN_REPAYMENT:t('Remboursement','Repayment'),LEDGER_LOAN_DISBURSEMENT:t('Prêt accordé','Loan disbursed'),LEDGER_EXPENSE:t('Dépense','Expense'),LEDGER_REVERSAL:t('Annulation','Reversal')};
  const render=x=>{
    const title=x.reversal?labels.LEDGER_REVERSAL:labels[x.code]??(x.amount>0?t('Entrée','Inflow'):t('Sortie','Outflow'));
    const when=new Date(x.at).toLocaleString(document.documentElement.lang==='en'?'en-CM':'fr-CM',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
    const row=line(el,when+' · '+title+(x.own?'':t(' · hors séance',' · other activity')),(x.amount>0?'+':'')+money(x.amount));
    row.title=x.id;root.append(row);
  };
  r.items.forEach(render);
  if(!r.items.length)root.append(el('p',t('Aucun mouvement de caisse durant cette période.','No cash movements in this period.')));
  if(r.later.length){
    root.append(line(el,t('Après clôture, hors solde historique','After closure, excluded from historic balance'),money(r.late)));
    r.later.forEach(render);
  }
  root.append(el('small',t('Francs CFA · écritures comptabilisées disponibles sur cet appareil. Les saisies en attente sont exclues.','CFA francs · posted entries on this device. Pending entries excluded.')));
  if(r.pending)root.append(line(el,t('Reçus en attente','Pending receipts'),String(r.pending)));
  const save=el('button',t('Télécharger l’état de caisse','Save cash statement'),'secondary');save.type='button';
  save.onclick=()=>{
    const rows=[r.meetingTitle,r.closedAt?t('Clôture du ','Closed on ')+new Date(r.closedAt).toLocaleString(document.documentElement.lang==='en'?'en-CM':'fr-CM'):t('Séance en cours · provisoire','Meeting in progress · provisional')];
    for(const n of root.children){
      if(n===save)continue;
      if(n===list||n===explain){
        for(const part of n.children)rows.push([...part.children].map(x=>x.textContent).join('  ')||part.textContent);
      }else rows.push([...n.children].map(x=>x.textContent).join('  ')||n.textContent);
    }
    const link=el('a'),url=URL.createObjectURL(new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    link.href=url;link.download='Eco-caisse-'+(r.closedAt?new Date(r.closedAt).toISOString().slice(0,10):'provisoire')+'.txt';
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1800);
  };
  root.append(save);
  return root;
}
