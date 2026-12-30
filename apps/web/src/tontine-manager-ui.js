import {tontineEquity,reconcileParticipants,compareCalendars} from '../../../packages/completion/src/tontine-equity.js';
import {tontineTimeline}from'./tontine-timeline.js';
import {contextLink}from'./context-link.js';
const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
const value=id=>String(document.getElementById(id)?.value??'').trim();
const num=id=>Number(value(id));

export function mountTontineManagerUI({app,getRubrics,getMembers,notify=()=>{},showError=console.error,fmt=n=>String(n),isManager=()=>false}){
  const cycleForm=document.getElementById('tontineCycleForm'),shareForm=document.getElementById('tontineShareForm'),root=document.getElementById('tontineManagerList');
  if(!cycleForm||!shareForm||!root)return{refresh:async()=>{}};
  let cycles=[],shares=[],liveRubrics=[];
  const option=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o;};
  const tontineRubrics=()=>((liveRubrics.length?liveRubrics:getRubrics())??[]).filter(r=>r.status!=='ARCHIVED'&&r.activityPlan?.kind==='TONTINE');
  const readPlan=()=>{
    const rounds=num('tontineCycleRounds'),capacity=num('tontineCyclePots');
    if(!Number.isSafeInteger(rounds)||rounds<1||rounds>10000)throw Error('Précisez le nombre de séances du cycle.');
    const text=value('equityCalls'),calls=text?text.split(/[,;\s]+/).map(Number):Array(rounds).fill(1);
    if(text&&!/^\d+(?:[,;\s]+\d+)*$/.test(text)||calls.length!==rounds)throw Error('Indiquez un nombre entier pour chaque séance, dans l’ordre.');
    const unit=num('equityUnit'),parts=num('equityParts');
    if(!unit||!parts)throw Error('Indiquez la mise et le nombre de parts.');
    const plan=tontineEquity({unit,parts,rounds,calls,capacity});
    return {...plan,equityUnit:unit,equityParts:parts,equityCalls:calls};
  };
  const compare=el('details',undefined,'eco-cash-report'),proposals=el('div',undefined,'stack');
  compare.hidden=true;compare.append(el('summary','Comparer les calendriers avant de choisir'),el('p','Essais sans écriture. Seul le règlement du groupe détermine les appels. Vérifiez les échéances et les frais avant de créer le cycle.','hint'),proposals);
  cycleForm.append(compare);
  const renderScenarios=()=>{
    proposals.replaceChildren();
    if(!compare.open||compare.hidden)return;
    try{
      const unit=num('equityUnit'),parts=num('equityParts'),rounds=num('tontineCycleRounds');
      for(const {key,calls,capacity,result} of compareCalendars(unit,parts,rounds)){
        const item=el('article',undefined,'item');
        const title=key==='simple'?'Un appel par séance':key==='pause'?'Appels puis pause':key==='last'?'Complément à la dernière séance':'Appels répartis';
        item.append(el('strong',title+' · '+fmt(result.due)+' par part'),el('p','Appels · '+calls.join(' · ')),el('p','Montant à prévoir par part et par séance · '+result.schedule.map(s=>fmt(s.payment)).join(' / '),'hint'),el('p','Pots finançables · '+result.schedule.map(s=>s.pots).join(' · ')));
        const details=el('details');details.append(el('summary','Contrôler les reports'));
        for(const s of result.schedule)details.append(el('p','N° '+s.round+' · Collecte '+fmt(s.collected)+' · Remise '+fmt(s.pots*result.due)+' · Report '+fmt(s.reserve)));
        const pick=el('button','Utiliser cette proposition','secondary');pick.type='button';
        pick.onclick=()=>{document.getElementById('equityCalls').value=calls.join(' ');document.getElementById('tontineCyclePots').value=String(capacity);compare.open=false;explainPot();document.getElementById('equityCalls').focus();};
        item.append(details,pick);proposals.append(item);
      }
    }catch{proposals.append(el('p','Renseignez la mise, les parts et les séances pour voir les options.','hint'));}
  };
  compare.ontoggle=renderScenarios;
  const explainPot=()=>{
    const input=document.getElementById('tontineCycleAmount');if(!input)return;
    let hint=document.getElementById('tontinePotExplanation');
    if(!hint){hint=el('small','');hint.id='tontinePotExplanation';hint.className='hint';input.closest('label')?.append(hint);}
    const rubric=tontineRubrics().find(r=>r.id===value('tontineCycleRubric'));
    if(!rubric){compare.hidden=true;hint.textContent='Choisissez d’abord une tontine.';return;}
    const plan=rubric.activityPlan??{};
    const cycleName=document.getElementById('tontineCycleName');
    if(cycleName&&(!cycleName.value||cycleName.dataset.autoName==='1')){cycleName.value=rubric.name+' — exercice '+new Date().getFullYear();cycleName.dataset.autoName='1';}
    const cash=!plan.contributionMode||plan.contributionMode==='MONEY';
    for(const id of ['equityUnit','equityParts','equityCalls']){
      const field=document.getElementById(id);if(field){field.disabled=!cash;field.closest('label').hidden=!cash;}
    }
    input.readOnly=cash;
    if(input.dataset.source!==rubric.id){
      input.dataset.source=rubric.id;
      for(const [id,v] of Object.entries({equityUnit:plan.nominalAmount?.amount,equityParts:plan.shareCount??plan.memberCount,equityCalls:'',tontineCycleRounds:plan.sessions??plan.duration?.value,tontineCyclePots:plan.potCount??1})){
        const field=document.getElementById(id);if(field)field.value=v||'';
      }
    }
    input.value='';compare.hidden=!cash;renderScenarios();
    if(!cash){hint.textContent='En nature ou mixte. Vérifiez séparément les quantités et la valeur convenue.';return;}
    try{
      const p=readPlan();input.value=String(p.due);
      const nominal=p.equityUnit,parts=p.equityParts,pots=num('tontineCyclePots');
      const average=nominal*parts/pots;
      hint.textContent=fmt(p.equityUnit)+' × '+p.totalUnits+' unités par part. Total du cycle '+fmt(p.principal)+'. Pots finançables par séance si tout est versé ∙ '+p.schedule.map(x=>x.pots).join(' · ')+'.';
      if(pots>1&&Number.isSafeInteger(average)&&average!==p.due)hint.textContent+=' À titre de comparaison, un seul appel partagé entre '+pots+' bénéficiaires représente '+fmt(average)+' chacun. Le droit reste fixé au cumul du cycle.';
    }catch(error){hint.textContent=error.message==='TONTINE_ROUND_CAPACITY_EXCEEDED'?'Augmentez le maximum de pots ou ajustez les appels pour servir tout le monde.':error.message;}
  };
  const settle=(cycle,own)=>{
    const panel=el('details',undefined,'eco-cash-report'),state=cycle.data.completionState;
    panel.append(el('summary','Contrôler les versements et les pots'));
    const content=el('div',undefined,'stack');panel.append(content);
    panel.ontoggle=async()=>{
      if(!panel.open||content.childElementCount)return;
      try{
        const groupId=app.activeGroup(),[meetings,ledger]=await Promise.all([app.listMeetings(),app.ledger()]);
        if(app.activeGroup()!==groupId||!panel.isConnected)return;
        const selected=new Set(JSON.parse(cycle.data.settlementMeetings??'[]'));
        const result=el('div'),action=el('button',state==='DRAFT'?'Valider le contrat':state==='VALIDATED'?'Activer le cycle':'Clôturer le cycle','primary');
        action.type='button';
        const proof=()=>{
          result.replaceChildren();
          const included=own.filter(s=>s.data.completionState!=='CANCELLED'),paid=[];
          const due=Number(cycle.data.nominalPotAmount);
          for(const s of included){
            const entry=ledger.entries?.find(e=>e.id===s.data.benefitLedgerEntryId&&e.sourceId===s.id&&e.descriptionCode==='LEDGER_TONTINE_BENEFIT');
            if(entry&&!ledger.entries.some(e=>e.reversalOfEntryId===entry.id))paid.push({membershipId:s.data.membershipId,amount:entry.lines.reduce((v,l)=>v+l.credit,0)});
          }
          const contributions=ledger.receipts.filter(r=>!r.localPending&&r.rubricId===cycle.data.rubricId&&selected.has(r.meetingId)&&r.amount.currency===cycle.data.currency);
          const report=reconcileParticipants(included.map(s=>s.data.membershipId),due,contributions,paid);
          result.append(el('p',selected.size+' / '+cycle.data.rounds+' séances clôturées. Frais et intentions locales exclus.'));
          for(const r of report.balances){
            const row=el('div',undefined,'eco-cash-line');
            row.append(el('strong',getMembers().find(m=>m.id===r.membershipId)?.displayName??'Participant'),el('span','Dû '+fmt(r.due)+' · versé '+fmt(r.paid)+' · reçu '+fmt(r.received)),el('span',!r.remaining&&!r.unserved?'Équilibré':'Écart à justifier'));
            result.append(row);
          }
          action.disabled=state==='ACTIVE'&&(!report.balanced||selected.size!==cycle.data.rounds||!navigator.onLine);
        };
        content.append(el('p','Sélectionnez les séances de cette tontine. Un écart individuel empêche la clôture, même si le total du groupe est équilibré.'));
        for(const m of meetings.filter(x=>x.status==='closed')){
          const label=el('label',undefined,'check'),check=el('input');check.type='checkbox';check.checked=selected.has(m.id);check.disabled=state==='COMPLETED';
          check.onchange=()=>{if(check.checked)selected.add(m.id);else selected.delete(m.id);proof();};
          label.append(check,document.createTextNode(m.title+' · '+new Date(m.openedAt).toLocaleDateString('fr-CM')));content.append(label);
        }
        content.append(result);proof();
        if(['DRAFT','VALIDATED','ACTIVE'].includes(state))content.append(action);
        action.onclick=async()=>{
          if(!confirm(action.textContent+' ?'))return;
          try{action.disabled=true;const next=state==='DRAFT'?'VALIDATED':state==='VALIDATED'?'ACTIVE':'COMPLETED';
            await app.transitionCompletion(cycle.id,next,Number(cycle.data.completionVersion),next==='COMPLETED'?{settlementMeetings:[...selected]}:{});
            await refresh();
          }catch(e){showError(e);}finally{proof();}
        };
      }catch(e){showError(e);}
    };
    return panel;
  };
  const populate=()=>{
    const rubric=document.getElementById('tontineCycleRubric'),cycle=document.getElementById('tontineShareCycle'),member=document.getElementById('tontineShareMember');
    const previousRubric=rubric.value,previousCycle=cycle.value,previousMember=member.value;
    rubric.replaceChildren(option('','Choisir une rubrique Tontine'));
    for(const r of tontineRubrics())rubric.append(option(r.id,r.name));
    if([...rubric.options].some(o=>o.value===previousRubric))rubric.value=previousRubric;
    cycle.replaceChildren(option('','Choisir un cycle'));for(const c of cycles)cycle.append(option(c.id,c.title));
    if([...cycle.options].some(o=>o.value===previousCycle))cycle.value=previousCycle;
    member.replaceChildren(option('','Choisir un membre'));for(const m of getMembers())member.append(option(m.id,m.displayName));
    if([...member.options].some(o=>o.value===previousMember))member.value=previousMember;
    if(!rubric.value&&rubric.options.length===2)rubric.selectedIndex=1;
    if(!cycle.value&&cycle.options.length===2)cycle.selectedIndex=1;
    if(!member.value&&member.options.length===2)member.selectedIndex=1;
    explainPot();
  };
  const renderCatalog=()=>{
    const catalog=document.getElementById('tontineRubricCatalog');if(!catalog)return;catalog.replaceChildren();
    const rows=tontineRubrics();if(!rows.length){catalog.append(el('p','Aucune rubrique Tontine dans ce groupe.','hint'));return;}
    for(const r of rows){const p=r.activityPlan??{},a=el('article',undefined,'item'),parts=Number(p.shareCount??p.memberCount??0),nominal=Number(p.nominalAmount?.amount??0),pots=Math.max(1,Number(p.potCount??1)),a0=nominal.toLocaleString('fr-FR')+' F par unité · '+parts+' parts · '+pots+' pots maximum par séance';a.append(el('strong',r.name),el('p',a0));const choose=el('button','Configurer cette Tontine','secondary');choose.type='button';choose.onclick=()=>{const s=document.getElementById('tontineCycleRubric');if(s){s.value=r.id;s.dispatchEvent(new Event('change'));s.scrollIntoView({behavior:'smooth',block:'center'});}};a.append(choose);catalog.append(a);}
  };
  const renderRanking=()=>{
    const box=document.getElementById('tontineRankingList');if(!box)return;box.replaceChildren();if(!cycles.length){box.append(el('p','Créez d’abord un exercice / cycle pour classer les bénéficiaires.','hint'));return;}
    for(const cycle of cycles){const card=el('article',undefined,'item');card.append(el('strong',cycle.title));const related=shares.filter(s=>s.data?.cycleId===cycle.id).sort((a,b)=>Number(a.data?.scheduledRound??999)-Number(b.data?.scheduledRound??999)||Number(a.data?.scheduledSlot??999)-Number(b.data?.scheduledSlot??999));
      if(!related.length){card.append(el('p','Aucun bénéficiaire / part ajouté.','hint'));box.append(card);continue;}let rank=0;for(const share of related){rank++;const m=getMembers().find(x=>x.id===share.data?.membershipId),row=el('div',undefined,'result-row'),left=el('span',`${rank}. ${m?.displayName??share.data?.membershipId??'Membre'} · ${share.title}`),right=el('strong',share.data?.scheduledRound?`Tour ${share.data.scheduledRound} · pot ${share.data?.scheduledSlot??'—'}`:'Non classé');row.append(left,right);if(isManager()&&String(share.data?.completionState??'')!=='SERVED'){const b=el('button','Classer / déplacer','link-btn');b.type='button';b.onclick=()=>void(async()=>{try{const raw=prompt('Numéro du tour / rang',String(share.data?.scheduledRound??rank));if(raw===null)return;const round=Number(raw);if(!Number.isSafeInteger(round)||round<1)throw Error('Rang invalide.');await app.scheduleTontineShare(share.id,round,Number(share.data?.completionVersion??1));notify('Classement mis à jour.');await refresh();}catch(e){showError(e);}})();row.append(b);}card.append(row);}box.append(card);}
  };
  const render=()=>{
    renderCatalog();renderRanking();root.replaceChildren();
    if(!app.activeGroup()){root.append(el('p','Sélectionnez un groupe.','hint'));return;}
    if(!tontineRubrics().length){root.append(el('p','Ce groupe n’a encore aucune rubrique Tontine active. Créez ou activez une rubrique Tontine avant de créer un cycle.','truth-notice'));return;}
    if(!cycles.length){root.append(el('p','Aucun cycle Tontine permanent enregistré. Créez-en un depuis une rubrique Tontine du groupe.','hint'));return;}
    for(const cycle of cycles){
      const card=el('article',undefined,'item'),data=cycle.data??{};
      card.append(el('strong',cycle.title),tontineTimeline(shares.filter(s=>s.data?.cycleId===cycle.id),getMembers()),el('p',(data.rounds??'—')+' tour(s) · '+(data.potsPerRound??'—')+' pot(s) par tour'+(data.nominalPotAmount?' · pot prévu '+fmt(Number(data.nominalPotAmount)):'') ));
      const list=el('div',undefined,'stack'),own=shares.filter(s=>s.data?.cycleId===cycle.id).sort((a,b)=>Number(a.data?.scheduledRound??999)-Number(b.data?.scheduledRound??999));
      if(isManager()&&data.nominalPotAmount>0)card.append(settle(cycle,own));
      for(const share of own){
        const row=el('article',undefined,'item'),m=getMembers().find(x=>x.id===share.data?.membershipId),state=String(share.data?.completionState??'REGISTERED');
        row.append(el('strong',share.title),m?contextLink(m.displayName,'member',m.id):el('span','Membre'),el('p',(m?.displayName??share.data?.membershipId??'Membre')+' · '+state+' · tour '+(share.data?.scheduledRound??'non programmé')));
        if(isManager()){
          const actions=el('div',undefined,'actions');
          if(state!=='SERVED'&&state!=='CANCELLED'){
            const schedule=el('button','Programmer / reprogrammer','secondary');schedule.type='button';schedule.onclick=()=>void(async()=>{try{const raw=prompt('Numéro du tour',String(share.data?.scheduledRound??1));if(raw===null)return;const round=Number(raw);if(!Number.isSafeInteger(round)||round<1)throw Error('Le numéro du tour doit être un entier positif.');await app.scheduleTontineShare(share.id,round,Number(share.data?.completionVersion??1));notify('Part programmée.');await refresh();}catch(e){showError(e);}})();actions.append(schedule);
          }
          if(state==='SCHEDULED'){
            const serve=el('button','Servir le pot','primary');serve.type='button';serve.onclick=()=>void(async()=>{try{const raw=prompt('Montant réellement décaissé (F CFA)',String(data.nominalPotAmount??''));if(raw===null)return;const amount=Number(raw);if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Le montant réellement décaissé doit être positif.');if(amount!==data.nominalPotAmount)throw Error('Le montant doit être exactement égal au cumul dû pour cette part, hors frais.');const posted=await app.serveTontineShare(share.id,{amount,expectedVersion:Number(share.data?.completionVersion??1)});notify(posted.entry?.localPending||!navigator.onLine?'Remise en attente de confirmation.':'Remise du pot inscrite au journal.');await refresh();}catch(e){showError(e);}})();actions.append(serve);
          }
          if(state!=='SERVED'&&state!=='CANCELLED'){
            const cancel=el('button','Annuler la part','link-btn');cancel.type='button';cancel.onclick=()=>void(async()=>{try{await app.transitionCompletion(share.id,'CANCELLED',Number(share.data?.completionVersion??1),{},'Annulation depuis le gestionnaire Tontines');notify('Part annulée sans effacer son historique.');await refresh();}catch(e){showError(e);}})();actions.append(cancel);
          }
          row.append(actions);
        }
        list.append(row);
      }
      if(!own.length)list.append(el('p','Aucune part enregistrée.','hint'));card.append(list);root.append(card);
    }
  };
  const refresh=async()=>{
    if(!app.activeGroup()){cycles=[];shares=[];liveRubrics=[];populate();render();return;}
    [cycles,shares,liveRubrics]=await Promise.all([app.listCompletion('TONTINE_CYCLE'),app.listCompletion('TONTINE_SHARE'),app.listRubrics()]);populate();render();
  };
  document.getElementById('tontineCycleRubric')?.addEventListener('change',explainPot);
  document.getElementById('tontineCycleName')?.addEventListener('input',e=>{e.currentTarget.dataset.autoName='0';});
  for(const id of ['tontineCyclePots','tontineCycleRounds','equityUnit','equityParts','equityCalls'])document.getElementById(id)?.addEventListener('input',explainPot);
  cycleForm.addEventListener('submit',e=>{e.preventDefault();void(async()=>{try{
    const rubricId=value('tontineCycleRubric');if(!rubricId)throw Error('Choisissez une rubrique Tontine avant de créer le cycle.');
    const rubric=tontineRubrics().find(r=>r.id===rubricId);if(!rubric)throw Error('La rubrique choisie n’est pas une rubrique Tontine active.');
    const rounds=num('tontineCycleRounds'),potsPerRound=num('tontineCyclePots');if(!Number.isSafeInteger(rounds)||rounds<1||!Number.isSafeInteger(potsPerRound)||potsPerRound<1)throw Error('Renseignez un nombre de tours et de pots valide.');
    const cash=!rubric.activityPlan?.contributionMode||rubric.activityPlan.contributionMode==='MONEY',p=cash?readPlan():null;
    await app.createTontineCycle({rubricId,name:value('tontineCycleName')||rubric.name,rounds,potsPerRound,nominalPotAmount:p?.due??(num('tontineCycleAmount')||undefined),...(p?{equityUnit:p.equityUnit,equityParts:p.equityParts,equityCalls:p.equityCalls}:{})});
    delete document.getElementById('tontineCycleAmount').dataset.source;
    notify('Cycle Tontine créé.');cycleForm.reset();await refresh();
  }catch(err){showError(err);}})();});
  shareForm.addEventListener('submit',e=>{e.preventDefault();void(async()=>{try{
    const cycleId=value('tontineShareCycle');if(!cycleId)throw Error('Créez ou sélectionnez d’abord un cycle Tontine.');
    if(!cycles.some(c=>c.id===cycleId))throw Error('Le cycle sélectionné n’existe plus. Actualisez la page avant de continuer.');
    const membershipId=value('tontineShareMember');if(!membershipId)throw Error('Choisissez le membre qui porte cette part.');
    await app.addTontineShare({cycleId,membershipId,label:value('tontineShareLabel')});
    notify('Part Tontine ajoutée.');document.getElementById('tontineShareLabel').value='';await refresh();
  }catch(err){showError(err);}})();});
  document.getElementById('tontineRubricCreateForm')?.addEventListener('submit',e=>{e.preventDefault();void(async()=>{try{
    const name=value('tontineRubricCreateName'),nominal=num('tontineRubricCreateNominal'),sharesCount=num('tontineRubricCreateShares'),pots=num('tontineRubricCreatePots');if(!name||!Number.isSafeInteger(nominal)||nominal<0||!Number.isSafeInteger(sharesCount)||sharesCount<1||!Number.isSafeInteger(pots)||pots<1||pots>sharesCount)throw Error('Vérifiez le nom, le montant, les parts et les pots.');
    const model={ruleRealityStatus:'UNKNOWN',targetMode:'OPEN',mandatoryForAbsentees:false,shortfallHandling:'LEAVE_SHORT',payoutMode:'COLLECTED_ONLY',immediateFullPayout:false};
    const created=await app.createRubric({name,model}),sessions=Math.max(1,Math.ceil(sharesCount/pots)),key='tontine_'+Date.now().toString(36);
    await app.updateRubricActivityPlan(created.id,{key,name,kind:'TONTINE',nominalAmount:{currency:'XAF',amount:nominal},amountBasis:'PER_SHARE',participationMode:'OPTIONAL',contributionMode:'MONEY',memberCount:sharesCount,shareCount:sharesCount,potCount:pots,sessions,duration:{value:sessions,unit:'SESSIONS'},managementFeePerPayment:0,estimatedExternalCostRate:0,fixedCostPerSession:0});
    notify('Rubrique Tontine créée dans ce groupe.');e.currentTarget.reset();await refresh();const s=document.getElementById('tontineCycleRubric');if(s){s.value=created.id;s.dispatchEvent(new Event('change'));}
  }catch(err){showError(err);}})();});
  return{refresh};
}
