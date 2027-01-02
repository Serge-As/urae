import {openMemberSynthesis} from './member-synthesis-ui.js';
import {openSessionRehearsal} from './session-rehearsal.js';
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
export function createFinancialWorkUI({app,tx,notify,isManager=()=>false,memberList=()=>[],activeMeeting=()=>'',meetingTitle=id=>id,publicationDrafts=()=>[],summary,edit,resume,waitForEntries=async()=>{},memberName=id=>id,openDetail=()=>{},isLiveConnected=()=>false}){
  const modes=new Map(),passages=new Map();let current=null,busy=null;
  const scope=(meetingId)=>JSON.stringify([app.currentActor(),app.activeGroup(),meetingId]);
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
  const publish=async(meetingId,membershipId,root,review)=>{
    if(!meetingId||!isManager()||publishing)return;
    const k=scope(meetingId),valid=()=>scope(meetingId)===k&&isManager();
    publishing=true;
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
      const pending=()=>[...app.pendingFinancialCellTargets(),...app.pendingFinancialSheetEntries()].some(x=>
        x.meetingId===meetingId&&(!membershipId||x.membershipId===membershipId)&&['QUEUED','IN_FLIGHT','PENDING','SENDING','RETRY'].includes(x.status));
      if(pending())await resume();
      if(!valid())return;
      const {items}=await app.pendingPublications(meetingId,membershipId);
      if(!valid())return;
      if(!items.length){
        notify(pending()?tx('Saisie encore en synchronisation. Réessayez dès sa confirmation.','Entry still syncing. Retry once confirmed.'):
          tx('Aucune nouvelle donnée à publier pour cette sélection.','No new data to publish for this selection.'));return;
      }
      const content=node('div',undefined,'eco-publication-preview'),list=node('ul',undefined,'eco-publish-list');
      content.append(node('p',meetingTitle(meetingId),'eco-publication-session'));
      if(!membershipId)content.append(node('p',tx('Chaque membre reçoit uniquement ses propres montants.','Each member receives only their own amounts.')));
      if(pending())content.append(node('strong',tx('Les saisies encore en transit resteront à publier.','Entries in transit will remain unpublished.')));
      for(const item of items){
        const line=node('li');
        line.append(node('strong',memberName(item.membershipId)),node('span',item.lines+(item.lines===1?tx(' rubrique',' category'):tx(' rubriques',' categories'))));
        list.append(line);
      }
      content.append(list);
      if(membershipId){
        const snapshot=await app.financialPassageSummary(meetingId,membershipId,[],true);
        if(!valid())return;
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
      notify(message);
      return message;
    }catch(e){
      const message=navigator.onLine===false||e.message==='NETWORK_UNAVAILABLE'
        ?tx('Saisies conservées. Revenez en ligne pour publier la version synchronisée.','Entries saved. Reconnect to publish the synchronized version.')
        :tx('Publication non confirmée. Actualisez la séance puis réessayez.','Publication unconfirmed. Refresh the meeting and try again.');
      notify(message);return message;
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
    const hosts=[...document.querySelectorAll('[data-canonical-financial-host="1"][data-canonical-table-ready="1"]')];
    for(const root of hosts){
      let bar=root.querySelector(':scope > .eco-work-toolbar');if(!bar){bar=node('div',undefined,'eco-work-toolbar');root.prepend(bar);}bar.replaceChildren();
      if(!isManager()){bar.remove();continue;}
      const meetingId=root.dataset.meetingId||root.dataset.publicationMeeting||current?.meetingId||activeMeeting()||'',mode=meetingId?modes.get(scope(meetingId)):null;
      const label=mode==='REUNION'?tx('Réunion','Meeting'):mode==='HORS_REUNION'?tx('Hors réunion','Outside meeting'):tx('Mode à choisir','Choose a mode');
      const status=navigator.onLine===false?tx('hors ligne · saisies conservées ici','offline · entries saved here'):isLiveConnected()?tx('Live connecté','Live connected'):tx('connexion Live en attente','Live connection pending');
      const indicator=node('strong',label+' · '+status);indicator.setAttribute('role','status');bar.append(indicator);publicationControls(bar,root,meetingId);
      const review=node('button',tx('Vérifier le membre et terminer','Review member and finish'),'secondary');review.type='button';review.disabled=!current||Boolean(meetingId&&current.meetingId!==meetingId);review.onclick=()=>void finish().catch(e=>notify(String(e.message)));bar.append(review);
      const change=node('button',tx('Choisir le mode','Choose mode'),'secondary');change.type='button';change.disabled=!meetingId;change.onclick=()=>void choose(meetingId,true).catch(e=>notify(String(e.message)));bar.append(change);
      const echo=node('button',tx('Relecture vocale','Read amount aloud'),'secondary');echo.type='button';echo.onclick=()=>window.dispatchEvent(new CustomEvent('eco:voice-echo-settings'));bar.append(echo);
      const practice=node('button',tx('S’entraîner sans toucher la caisse','Practice without changing the cashbook'),'secondary eco-session-practice-open');practice.type='button';practice.onclick=()=>openSessionRehearsal({tx,engineRequest:input=>app.engineRehearsal(input),scope:()=>JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]),getReleaseVersion:()=>document.querySelector('meta[name="eco-release"]')?.content||'1.5.2.37-engine-rehearsal'});bar.append(practice);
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
  window.addEventListener('eco:live-connected',toolbar);
  window.addEventListener('eco:live-disconnected',toolbar);
  window.addEventListener('offline',toolbar);
  const needsReview=(meetingId,membershipId)=>Boolean(current&&current.groupId===app.activeGroup()&&current.actorId===app.currentActor()&&(current.meetingId!==meetingId||current.membershipId!==membershipId));
  const visit=async(meetingId,membershipId)=>{if(busy)return busy;if(!needsReview(meetingId,membershipId))return true;busy=finish();try{return await busy;}finally{busy=null;}};
  return{before,finish,toolbar,visit,needsReview};
}

