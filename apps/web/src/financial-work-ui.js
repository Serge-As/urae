import {openMemberSynthesis} from './member-synthesis-ui.js';
import {openSessionRehearsal} from './session-rehearsal.js';
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
export function createFinancialWorkUI({app,tx,notify,isManager=()=>false,memberList=()=>[],activeMeeting=()=>'',meetingTitle=id=>id,publicationDrafts=()=>[],summary,edit,resume,compareAmounts,retryEntries,waitForEntries=async()=>{},memberName=id=>id,openDetail=()=>{},isLiveConnected=()=>false}){
  const modes=new Map(),passages=new Map();let current=null,busy=null;
  const scope=(meetingId)=>JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup(),meetingId]);
  const prompt=({title,content,actions,loading})=>new Promise(resolve=>{
    const previous=document.activeElement,d=node('dialog',undefined,'eco-work-dialog');d.append(node('h2',title));if(content){d.append(content);if(content.classList.contains('eco-publication-preview'))d.classList.add('eco-publication-dialog');}
    const controls=node('div',undefined,'eco-work-actions');for(const action of actions){const b=node('button',action.label,action.primary?'primary':'secondary');b.type='button';if(action.value===false)b.dataset.return='1';b.onclick=()=>{d.close();d.remove();previous?.focus?.();resolve(action.value);};controls.append(b);}d.append(controls);
    d.addEventListener('cancel',()=>{d.remove();resolve(null);},{once:true});document.body.append(d);d.showModal();
    if(loading){for(const b of controls.querySelectorAll('button'))b.disabled=true;void loading(content).then(()=>{for(const b of controls.querySelectorAll('button'))b.disabled=false;}).catch(error=>{content.replaceChildren(node('p',tx('La synthèse ne peut pas encore être chargée. Vos saisies validées sont conservées. Réessayez.','The summary cannot be loaded yet. Your confirmed entries are saved. Please retry.')));for(const b of controls.querySelectorAll('[data-return]'))b.disabled=false;notify(String(error.message));});}
  });
  const delivery=new Map(),focus=new Map(),loadingModes=new Set();
  let publishing=false;
  const remember=ctx=>{
    if(!ctx?.meetingId)return;
    const k=scope(ctx.meetingId);
    modes.set(k,ctx.mode);
    delivery.set(k,ctx.distribution==='IMMEDIATE'?'IMMEDIATE':'SYNTHESIS');
  };
  const loadMode=async meetingId=>{
    const k=scope(meetingId);
    if(!meetingId||loadingModes.has(k)||modes.has(k)||navigator.onLine===false)return;
    loadingModes.add(k);
    try{
      const data=await app.financialWorkContext(meetingId);
      if(k===scope(meetingId)&&!modes.has(k)&&data?.context){remember(data.context);toolbar();}
    }catch{}finally{loadingModes.delete(k);}
  };
  // Surface the next action at the entry point even when the main toolbar
  // has scrolled away. Only the existing revision-checked publisher can send.
  const deliveries=new Map();
  const statusFor=meetingId=>{
    const k=scope(meetingId);
    if(!deliveries.has(k))deliveries.set(k,{items:[],loaded:false,revision:0,latest:null,report:''});
    return deliveries.get(k);
  };
  const roots=()=>[...document.querySelectorAll('[data-canonical-financial-host="1"][data-canonical-table-ready="1"]')];
  const meetingFor=root=>root.dataset.meetingId||root.dataset.publicationMeeting||current?.meetingId||activeMeeting()||'';
  const action=(text,fn,primary=false)=>{
    const b=node('button',text,primary?'primary':'secondary');b.type='button';b.onclick=fn;return b;
  };
  const localEntries=meetingId=>[...app.pendingFinancialCellTargets(),...app.pendingFinancialSheetEntries()]
    .filter(r=>r.meetingId===meetingId&&r.status!=='CONFIRMED');
  const held=r=>r.status==='CONFLICT'||app.financialReviewPending(r.meetingId,r.membershipId,r.rubricId);
  const renderDelivery=(root,meetingId)=>{
    let dock=root.querySelector(':scope > .eco-delivery-dock');
    if(!isManager()||!meetingId||meetingFor(root)!==meetingId){dock?.remove();return;}
    const status=statusFor(meetingId),instant=delivery.get(scope(meetingId))==='IMMEDIATE';
    const pending=localEntries(meetingId),heldRows=pending.filter(held);
    const fixed=root.dataset.membershipId;
    const latest=status.latest&&(!fixed||fixed===status.latest.membershipId)?status.latest:null;
    const local=pending.find(x=>x.membershipId===(fixed||latest?.membershipId))||pending.find(x=>!fixed||x.membershipId===fixed);
    const first=status.items.find(x=>x.membershipId===fixed)||status.items[0];
    const id=fixed||latest?.membershipId||local?.membershipId||first?.membershipId;
    const ready=status.items.some(x=>x.membershipId===id);
    const waiting=pending.filter(x=>x.membershipId===id);
    const compare=waiting.some(held);
    const newer=latest&&latest.phase==='DRAFT';
    const count=status.items.length;
    const label=root.querySelector('.eco-work-publication span');
    if(label)label.textContent=(instant?tx('Envoi immédiat','Instant delivery'):tx('Synthèse avant publication','Summary before publication'))+
      (fixed?' · '+memberName(fixed):'')+(count?' · '+count+tx(' à publier',' to publish'):'');
    if(!latest&&!count&&!local&&!status.report){dock?.remove();return;}
    if(!dock){
      dock=node('aside',undefined,'eco-delivery-dock');
      dock.setAttribute('aria-label',tx('Synchronisation et publication','Sync and publication'));
      root.append(dock);
    }
    const offline=navigator.onLine===false,failed=waiting.some(x=>x.status==='FAILED');
    const sending=!!waiting.length||latest?.phase==='LOCAL';
    let title=(id&&memberName(id))||meetingTitle(meetingId),detail='';
    let kind='ready';
    if(newer){
      kind='draft';detail=tx('Brouillon. Publier lance d’abord la validation.','Draft. Publishing starts with validation.');
    }else if(compare){
      kind='held';detail=tx('Montant à vérifier. Les autres saisies peuvent partir.','Check this amount. Other entries can sync.');
    }else if(sending||offline){
      kind='sending';
      if(offline)detail=tx('Hors ligne. Saisie conservée ici, envoi à la reconnexion.','Offline. Entry saved here and sent upon reconnection.');
      else if(failed||app.transportState?.().degraded||app.serverBudgetState?.().blocked)detail=tx('Envoi non confirmé. La saisie est conservée, ne la ressaisissez pas.','Unconfirmed. Your entry is saved. Do not enter it again.');
      else detail=tx('Envoi au groupe en cours. Confirmation attendue.','Sending to the group. Awaiting confirmation.');
    }else if(ready){
      detail=tx('Synchronisé entre gestionnaires. Fiche à publier.','Synced with managers. Ready for publication.');
    }else if(status.report){
      detail=status.report;
    }else if(latest?.phase==='REJECTED'){
      kind='held';detail=tx('Saisie à corriger avant publication.','Correct the entry before publishing.');
    }else if(instant){
      detail=tx('Confirmé par Eco. Partage automatique avec le membre.','Confirmed by Eco. Automatic member sharing.');
    }else if(latest){
      detail=tx('Confirmé par Eco. Vérifiez les données à publier.','Confirmed by Eco. Review data to publish.');
    }else{
      title=meetingTitle(meetingId);detail=tx('Des fiches restent à publier.','Some summaries need publishing.');
    }
    if(heldRows.length&&!compare)detail+=' · '+heldRows.length+tx(' à comparer',' to compare');
    const text=node('div',undefined,'eco-delivery-text');
    text.setAttribute('role','status');
    text.append(node('strong',title),node('span',detail));
    const actions=node('div',undefined,'eco-delivery-actions');
    if(heldRows.length)actions.append(action(tx('Comparer','Compare'),()=>void compareAmounts()));
    if(failed&&!offline)actions.append(action(tx('Réessayer','Retry'),()=>void retryEntries(meetingId,id)));
    if(id&&(newer||ready||(!instant&&latest&&latest.phase!=='REJECTED'&&!status.report)||sending)){
      const one=action(tx('Publier sa fiche','Publish summary'),()=>void publish(meetingId,id,root),true);
      one.title=tx('Publier pour ','Publish for ')+memberName(id);actions.append(one);
    }
    if(!instant||count||newer)actions.append(action(tx('Publier pour tous','Publish for all')+(count?' ('+count+')':''),()=>void publish(meetingId,undefined,root)));
    dock.dataset.state=kind;
    dock.replaceChildren(text,actions);
  };
  const paint=meetingId=>{
    for(const root of roots())if(meetingFor(root)===meetingId)renderDelivery(root,meetingId);
  };
  const readPending=async(meetingId,force=false)=>{
    if(!isManager()||!meetingId||navigator.onLine===false)return;
    const k=scope(meetingId),s=statusFor(meetingId);
    if(!force&&(s.loaded||s.loading))return;
    const version=++s.revision;s.loading=true;
    try{
      const {items}=await app.pendingPublications(meetingId);
      if(!isManager()||k!==scope(meetingId)||version!==s.revision)return;
      s.items=items;s.loaded=true;paint(meetingId);
    }catch{if(s.revision===version)s.loaded=false;}
    finally{if(s.revision===version)s.loading=false;}
  };
  const wake=(d,phase)=>{
    if(!isManager()||!d?.meetingId||!d.membershipId||d.groupId&&d.groupId!==app.activeGroup())return;
    const s=statusFor(d.meetingId);
    if(!(phase==='REMOTE'&&['DRAFT','LOCAL'].includes(s.latest?.phase))&&!(phase==='CONFIRMED'&&s.latest?.phase==='DRAFT'&&s.latest.membershipId!==d.membershipId))s.latest={membershipId:d.membershipId,phase};
    s.report='';paint(d.meetingId);
    if(phase!=='CONFIRMED'&&phase!=='REMOTE')return;
    // Manager push precedes creation of the member summary. Coalesce changes
    // from a burst and re-read the server manifest once, never on an interval.
    const k=scope(d.meetingId);
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>{if(k===scope(d.meetingId))void readPending(d.meetingId,true);},phase==='REMOTE'?420:60);
  };
  document.addEventListener('input',e=>{
    if(!isManager()||!e.target.matches?.('.cell-target-input'))return;
    const d=e.target.closest('.matrix-cell-entry')?.dataset;if(!d?.meetingId)return;
    if(e.target.value.trim()){const current=statusFor(d.meetingId).latest;if(current?.phase!=='DRAFT'||current.membershipId!==d.membershipId)wake(d,'DRAFT');}
    else{const s=statusFor(d.meetingId);s.latest=null;paint(d.meetingId);}
  });
  window.addEventListener('eco:financial-local-committed',e=>wake(e.detail,'LOCAL'));
  window.addEventListener('eco:financial-outbox-confirmed',e=>{
    const d=e.detail;
    if(d.actorId===app.currentActor()&&!['SUPERSEDED','CONSENSUS_REQUIRED','CLOCK_REVIEW'].includes(d.status))wake(d,'CONFIRMED');
  });
  window.addEventListener('eco:financial-command-rejected',e=>wake(e.detail,'REJECTED'));
  window.addEventListener('eco:financial-live-update',e=>{
    const {type,payload:p,groupId}=e.detail??{};
    if(type==='MEETING_UPDATE'&&p?.rubricId&&!p.decision&&p.actorId!==app.currentActor())wake({...p,groupId},'REMOTE');
  });
  window.addEventListener('eco:financial-data-changed',e=>{if(e.detail?.reviewed)wake(e.detail,'CONFIRMED');});
  window.addEventListener('eco:financial-sync-finished',()=>{for(const root of roots())renderDelivery(root,meetingFor(root));});
  window.addEventListener('online',()=>{for(const s of deliveries.values())s.loaded=false;toolbar();});
  const publish=async(meetingId,membershipId,root,review)=>{
    if(!meetingId||!isManager()||publishing)return;
    const k=scope(meetingId),valid=()=>scope(meetingId)===k&&isManager();
    publishing=true;
    const s=statusFor(meetingId);
    try{
      const drafts=publicationDrafts(root,meetingId,membershipId);
      if(drafts.length){
        const content=node('div');
        content.append(node('p',tx('Ces montants vont être validés avec les contrôles habituels. Les brouillons des autres gestionnaires restent privés.','These amounts will go through the usual validation. Other managers’ drafts remain private.')));
        for(const row of drafts)content.append(node('p',row.caption));
        const ok=await prompt({title:tx('Valider les saisies avant publication','Validate entries before publishing'),content,
          actions:[{label:tx('Valider et poursuivre','Validate and continue'),value:true,primary:true},{label:tx('Annuler','Cancel'),value:false}]});
        if(!ok||!valid())return;
        for(const row of drafts)if(!valid()||!await row.save()){
          notify(tx('Publication suspendue. Vérifiez la saisie restée en attente.','Publication paused. Check the pending entry.'));return;
        }
      }
      await waitForEntries(meetingId,membershipId);
      if(!valid())return;
      if(navigator.onLine===false)throw Error('NETWORK_UNAVAILABLE');
      const matching=()=>localEntries(meetingId).filter(x=>!membershipId||x.membershipId===membershipId);
      const pending=()=>matching().some(x=>!held(x));
      if(pending())await resume();
      if(!valid())return;
      const waiting=matching();
      const {items}=await app.pendingPublications(meetingId,membershipId);
      if(!valid())return;
      if(!items.length){
        if(waiting.some(held)){
          notify(tx('Cette fiche attend une décision. Utilisez « Comparer » pour choisir le montant.','Check the amount using “Compare” before publishing.'));return;
        }
        void readPending(meetingId,true);
        notify(pending()?tx('Saisie encore en synchronisation. Réessayez dès sa confirmation.','Entry still syncing. Retry once confirmed.'):
          tx('Aucune nouvelle donnée à publier pour cette sélection.','No new data to publish for this selection.'));return;
      }
      const content=node('div',undefined,'eco-publication-preview'),list=node('ul',undefined,'eco-publish-list');
      content.append(node('p',meetingTitle(meetingId),'eco-publication-session'));
      if(!membershipId)content.append(node('p',tx('Chaque membre reçoit uniquement ses propres montants.','Each member receives only their own amounts.')));
      if(waiting.length){
        const names=[...new Set(waiting.map(x=>memberName(x.membershipId)))].join(', ');
        content.append(node('strong',tx('Seuls les montants déjà confirmés par Eco seront publiés. Les saisies en attente ou à comparer restent sur cet appareil pour ','Only confirmed amounts will be published. Pending or disputed entries remain here for ')+names+'.','eco-publication-warning'));
      }
      for(const item of items){
        const line=node('li');
        line.append(node('strong',memberName(item.membershipId)),node('span',item.lines+(item.lines===1?tx(' rubrique',' category'):tx(' rubriques',' categories'))));
        list.append(line);
      }
      content.append(list);
      if(membershipId){
        const snapshot=await app.financialPassageSummary(meetingId,membershipId,[],true);
        if(!valid())return;
        if(snapshot.projectionSource==='LOCAL_CACHE')throw Error('NETWORK_UNAVAILABLE');
        for(const row of snapshot.lines){
          const observed=review?.lines?.find(x=>x.rubricId===row.rubricId);
          if(review&&(!observed||observed.cellVersion!==row.cellVersion||observed.current!==row.current))throw Error('PUBLICATION_CHANGED');
          const line=node('div',undefined,'eco-publication-value');
          line.append(node('span',row.rubricName),node('strong',new Intl.NumberFormat('fr-CM').format(row.current)+' F CFA'));
          content.append(line);
        }
      }
      content.append(node('p',tx('Vous pouvez publier seul. Les réserves restent ouvertes.','You can publish on your own. Reservations stay open.'),'eco-publication-note'));
      const ok=await prompt({title:membershipId?tx('Publier pour ce membre','Publish for this member'):tx('Publier pour tous les membres','Publish for all members'),content,
        actions:[{label:tx('Confirmer la publication','Confirm publication')+' ('+items.length+')',value:true,primary:true},{label:tx('Annuler','Cancel'),value:false}]});
      if(!ok||!valid())return;
      let published=0,failed=0,already=0;
      const progress=node('p','', 'eco-publish-progress');progress.setAttribute('role','status');
      (document.querySelector('dialog[open].eco-member-synthesis')||root?.querySelector('.eco-work-toolbar'))?.append(progress);
      const queue=items.slice();
      const send=async()=>{
        while(queue.length&&valid()){
          const item=queue.shift();
          try{
            const result=await app.publishFinancialMember(meetingId,item.membershipId,item.revision);
            if(result.published.includes(item.membershipId))published++;
            else if(result.failed.length)failed++;
            else already++;
          }catch{failed++;}
          progress.textContent=tx('Publication en cours','Publishing')+' · '+(published+already+failed)+' / '+items.length;
        }
      };
      await Promise.all(Array.from({length:Math.min(items.length,3)},send));progress.remove();
      if(!valid())return;
      const message=tx('Synthèses publiées','Summaries published')+' · '+published+' / '+items.length+
        (already?tx(' · déjà envoyées ',' · already sent ')+already:'')+(failed?tx(' · à vérifier ou réessayer ',' · check or retry ')+failed:'');
      s.report=message;s.latest=membershipId?{membershipId,phase:'SENT'}:null;
      if(!failed)s.items=s.items.filter(x=>!items.some(y=>x.membershipId===y.membershipId&&x.revision===y.revision));
      paint(meetingId);void readPending(meetingId,true);notify(message);
      return message;
    }catch(e){
      const message=navigator.onLine===false||e.message==='NETWORK_UNAVAILABLE'
        ?tx('Saisies conservées. Revenez en ligne pour publier la version synchronisée.','Entries saved. Reconnect to publish the synchronized version.')
        :tx('Publication non confirmée. Actualisez la séance puis réessayez.','Publication unconfirmed. Refresh the meeting and try again.');
      if(valid()){s.report=message;paint(meetingId);notify(message);}return message;
    }finally{publishing=false;}
  };
  const publicationControls=(bar,root,meetingId)=>{
    if(!meetingId||!isManager())return;
    void loadMode(meetingId);
    const key=scope(meetingId),instant=delivery.get(key)==='IMMEDIATE';
    const zone=node('div',undefined,'eco-work-publication');
    const label=node('span',instant?tx('Envoi immédiat','Instant delivery'):tx('Synthèse avant publication','Summary before publication'));
    const people=node('select');people.setAttribute('aria-label',tx('Membre à qui publier','Member to publish to'));
    people.append(new Option(tx('Choisir un membre','Choose a member'),''));
    for(const person of memberList())people.append(new Option(person.displayName,person.id));
    people.value=root.dataset.membershipId||focus.get(key)||(current?.meetingId===meetingId?current.membershipId:'')||'';
    const one=node('button',tx('Publier pour ce membre','Publish for this member'),'primary');
    const all=node('button',tx('Publier pour tous','Publish for all'),'secondary');
    one.type=all.type='button';one.disabled=!people.value;
    people.onchange=()=>{focus.set(key,people.value);one.disabled=!people.value;};
    one.onclick=()=>{if(people.value)void publish(meetingId,people.value,root);};
    all.onclick=()=>void publish(meetingId,undefined,root);
    if(root.dataset.membershipId){people.disabled=true;people.hidden=true;label.textContent+=' · '+memberName(root.dataset.membershipId);}
    zone.append(label,people,one,all);bar.append(zone);
  };
  document.addEventListener('focusin',event=>{
    const cell=event.target.closest?.('.matrix-cell-entry'),id=cell?.dataset.membershipId,meetingId=cell?.dataset.meetingId;
    if(!id||!meetingId||!isManager())return;
    focus.set(scope(meetingId),id);
    const root=cell.closest('[data-canonical-financial-host]');
    if(!root)return;
    if(root.dataset.financialMode==='individual'&&root.dataset.publicationMeeting!==meetingId){
      root.dataset.publicationMeeting=meetingId;toolbar();
    }
    const select=root.querySelector('.eco-work-publication select');
    if(select){select.value=id;select.nextElementSibling.disabled=!select.value;}
  });
  const toolbar=()=>{
    const hosts=roots();
    for(const root of hosts){
      let bar=root.querySelector(':scope > .eco-work-toolbar');if(!bar){bar=node('div',undefined,'eco-work-toolbar');root.prepend(bar);}bar.replaceChildren();
      if(!isManager()){bar.remove();root.querySelector('.eco-delivery-dock')?.remove();continue;}
      const meetingId=meetingFor(root),mode=meetingId?modes.get(scope(meetingId)):null;
      const label=mode==='REUNION'?tx('Réunion','Meeting'):mode==='HORS_REUNION'?tx('Hors réunion','Outside meeting'):tx('Mode à choisir','Choose a mode');
      const status=navigator.onLine===false?tx('hors ligne · saisies conservées ici','offline · entries saved here'):isLiveConnected()?tx('Live connecté','Live connected'):tx('connexion Live en attente','Live connection pending');
      const indicator=node('strong',label+' · '+status);indicator.setAttribute('role','status');bar.append(indicator);publicationControls(bar,root,meetingId);
      const review=node('button',tx('Vérifier le membre et terminer','Review member and finish'),'secondary');review.type='button';review.disabled=!current||Boolean(meetingId&&current.meetingId!==meetingId);review.onclick=()=>void finish().catch(e=>notify(String(e.message)));bar.append(review);
      const change=node('button',tx('Choisir le mode','Choose mode'),'secondary');change.type='button';change.disabled=!meetingId;change.onclick=()=>void choose(meetingId,true).catch(e=>notify(String(e.message)));bar.append(change);
      const echo=node('button',tx('Relecture vocale','Read amount aloud'),'secondary');echo.type='button';echo.onclick=()=>window.dispatchEvent(new CustomEvent('eco:voice-echo-settings'));bar.append(echo);
      const practice=node('button',tx('S’entraîner sans toucher la caisse','Practice without changing the cashbook'),'secondary eco-session-practice-open');practice.type='button';practice.onclick=()=>openSessionRehearsal({tx,engineRequest:input=>app.engineRehearsal(input),scope:()=>JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]),getReleaseVersion:()=>document.querySelector('meta[name="eco-release"]')?.content||'1.5.2.37-engine-rehearsal'});bar.append(practice);
      renderDelivery(root,meetingId);
      if(root.getClientRects().length)void readPending(meetingId);
    }
  };
  const choose=async(meetingId,change=false)=>{
    const key=scope(meetingId);if(modes.has(key)&&!change)return modes.get(key);
    let context;try{context=(await app.financialWorkContext(meetingId)).context;}catch{}
    if(context&&!change){remember(context);window.dispatchEvent(new CustomEvent('eco:financial-work-mode',{detail:context}));return context.mode;}
    const content=node('div'),choice=node('select'),label=node('label',tx('Diffusion aux membres','Member delivery'));
    choice.name='memberDistribution';
    choice.append(new Option(tx('Synthèse puis publication par un gestionnaire','Summary then publication by a manager'),'SYNTHESIS'),
      new Option(tx('Immédiatement après validation','Immediately after validation'),'IMMEDIATE'));
    choice.value=context?.distribution??delivery.get(key)??'SYNTHESIS';
    label.append(choice);content.append(label,node('p',tx('Les gestionnaires reçoivent les montants dès leur validation. En mode synthèse, chacun peut publier pour un membre ou pour tous à tout moment. Le rapprochement reste possible sans vote obligatoire.','Managers receive confirmed entries immediately. In summary mode any manager can publish for one or all members at any time. Reconciliation needs no vote.')));
    const mode=await prompt({title:tx('Comment travaillez-vous sur cette séance ?','How are you working on this meeting?'),content,actions:[{label:tx('En réunion','In a meeting'),value:'REUNION',primary:true},{label:tx('Hors réunion','Outside a meeting'),value:'HORS_REUNION'}]});if(!mode)return null;
    if(!isManager()||key!==scope(meetingId))return null;
    const distribution=choice.value;
    await app.chooseFinancialWorkMode(meetingId,mode,change,distribution);modes.set(key,mode);window.dispatchEvent(new CustomEvent('eco:financial-work-mode',{detail:{meetingId,mode,distribution}}));void resume();toolbar();return mode;
  };
  const finish=async()=>{
    if(!current)return true;const selected={...current},key=JSON.stringify([scope(selected.meetingId),selected.membershipId]),changed=[...(passages.get(key)??new Set())];
    const result=await openMemberSynthesis({app,selection:selected,changed,publish:isManager()?((all,data)=>publish(selected.meetingId,all?undefined:selected.membershipId,null,all?undefined:data)):undefined,memberName:memberName(selected.membershipId),summary,waitForEntries,tx,notify});
    if(result.modified){edit(selected,result.modified);return false;}
    if(result.detail){openDetail(result.detail);return false;}
    if(result.deferred){current=null;toolbar();return true;}
    if(!result.approved)return false;current=null;passages.delete(key);void resume();toolbar();return true;
  };
  const before=async(meetingId,membershipId,rubricId)=>{
    // A fast validation during the member review must await it, never silently
    // become an uncommitted draft because a focus handler already set busy.
    if(busy&&!await busy)return false;if(current&&(current.groupId!==app.activeGroup()||current.actorId!==app.currentActor()))current=null;busy=(async()=>{if(current&&(current.meetingId!==meetingId||current.membershipId!==membershipId)&&!await finish())return false;
      const mode=await choose(meetingId);if(!mode)return false;current={meetingId,membershipId,groupId:app.activeGroup(),actorId:app.currentActor()};app.beginFinancialPassage(meetingId,membershipId,mode);const key=JSON.stringify([scope(meetingId),membershipId]),set=passages.get(key)??new Set();set.add(rubricId);passages.set(key,set);toolbar();return true;})();try{return await busy;}finally{busy=null;}
  };
  window.addEventListener('eco:live-signal',e=>{if(e.detail?.type==='WORK_MODE_PROPOSAL'&&current&&e.detail.payload?.meetingId===current.meetingId&&!busy)notify(tx('Plusieurs gestionnaires saisissent cette séance : vous pouvez activer le mode Réunion.','Several managers are entering this meeting: Meeting mode is available.'));});
  window.addEventListener('eco:financial-work-mode',e=>{if(e.detail?.meetingId)remember(e.detail);toolbar();});
  window.addEventListener('eco:live-connected',()=>{for(const s of deliveries.values())s.loaded=false;toolbar();});
  window.addEventListener('eco:view-changed',()=>queueMicrotask(()=>{for(const r of roots())if(r.getClientRects().length)void readPending(meetingFor(r));}));
  window.addEventListener('eco:live-disconnected',toolbar);
  window.addEventListener('offline',toolbar);
  const needsReview=(meetingId,membershipId)=>Boolean(current&&current.groupId===app.activeGroup()&&current.actorId===app.currentActor()&&(current.meetingId!==meetingId||current.membershipId!==membershipId));
  const visit=async(meetingId,membershipId)=>{if(busy)return busy;if(!needsReview(meetingId,membershipId))return true;busy=finish();try{return await busy;}finally{busy=null;}};
  return{before,finish,toolbar,visit,needsReview};
}

