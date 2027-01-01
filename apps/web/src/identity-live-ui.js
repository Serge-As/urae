const el=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
const value=id=>String(document.getElementById(id)?.value??'').trim();
const row=(label,value)=>{const p=el('p');const b=el('strong',label+' : ');p.append(b,document.createTextNode(String(value??'—')));return p;};

export function mountIdentityLiveUI({app,notify=()=>{},showError=console.error,conservationMode=false}){
  let socket=null,lastSeq=0,lastSignalAt=0,activeGroup,activeActor,reconnectTimer=null,reconnectAttempt=0,wantConnection=true,eventQueue=Promise.resolve(),connectPromise=null;
  const pendingDraftSignals=new Map(),pendingPresenceSignals=new Map();let workMode='HORS_REUNION',probeTimer=null;
  const configureProbe=()=>{clearInterval(probeTimer);probeTimer=null;if(workMode!=='REUNION')return;probeTimer=setInterval(()=>{if(navigator.onLine!==false&&socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:'SYNC_PROBE',after:lastSeq}));},1000);};
  window.addEventListener('eco:financial-work-mode',e=>{workMode=e.detail?.mode??'HORS_REUNION';configureProbe();});

  const passportRoot=document.getElementById('identityPassport');
  if(!passportRoot)return{refresh:async()=>{},publishSignal:async()=>({accepted:false,reason:'LIVE_UI_UNMOUNTED'}),disconnect:()=>{}};
  const dnaRoot=document.getElementById('conciergeDna'),liveRoot=document.getElementById('premiumLiveStatus'),eventsRoot=document.getElementById('liveEventList'),memoryRoot=document.getElementById('conciergeMemoryList');

  const clearTimers=()=>{if(reconnectTimer){clearTimeout(reconnectTimer);reconnectTimer=null;}};
  const closeSocket=(reason='group-change')=>{clearTimers();clearInterval(probeTimer);probeTimer=null;try{socket?.close(1000,reason);}catch{}socket=null;};
  const dispatchDurableEvent=event=>{try{window.dispatchEvent(new CustomEvent('eco:live-event',{detail:event}));}catch{}};
  const dispatchEphemeralSignal=signal=>{const at=Date.parse(String(signal?.at??''))||Date.now();lastSignalAt=Math.max(lastSignalAt,at);try{window.dispatchEvent(new CustomEvent('eco:live-signal',{detail:signal}));}catch{}};
  const catchUpSignals=async()=>{if(!app.activeGroup()||!app.liveSignals)return;const data=await app.liveSignals(lastSignalAt),signals=data.signals??[];for(const signal of signals)dispatchEphemeralSignal(signal);lastSignalAt=Math.max(lastSignalAt,Number(data.latestAt??lastSignalAt));};
  const catchUp=async()=>{
    if(!app.activeGroup())return;
    for(let page=0;page<50;page++){
      const before=lastSeq,data=await app.liveEvents(lastSeq,500),events=data.events??[];
      for(const event of events){if(Number(event.seq??0)>lastSeq){await app.receiveFinancialLiveEvent?.({...event,groupId:activeGroup});renderEvent(event);dispatchDurableEvent(event);}}
      lastSeq=Math.max(lastSeq,Number(data.scannedCursor??lastSeq));
      const latest=Number(data.latest??lastSeq);
      if(data.hasMore===false||lastSeq>=latest||lastSeq===before)break;
    }
  };
  const scheduleReconnect=()=>{
    if(!wantConnection||!app.activeGroup()||navigator.onLine===false||reconnectTimer)return;
    // Persistent WebSocket recovery is deliberately NOT D1 polling. The first
    // retries are fast enough for collaborative finance; prolonged outages are
    // capped at one lightweight handshake every 30 s until a real connection
    // returns. A cached signed ticket avoids any D1 read on these reconnects.
    const backoff=[800,1800,4000,10000,30000][Math.min(reconnectAttempt,4)];
    reconnectAttempt=Math.min(reconnectAttempt+1,5);
    reconnectTimer=setTimeout(()=>{reconnectTimer=null;void connect();},backoff);
    if(liveRoot)liveRoot.append(row('Reconnexion','Canal interrompu · reprise automatique dans '+Math.round(backoff/1000)+' s'));
  };
  const renderEvent=event=>{
    if(event.type==='FINANCIAL_CELL_PROJECTION'){
      if(event.targetUserId===app.currentActor())window.dispatchEvent(new CustomEvent('eco:financial-live-update',{detail:event}));
      lastSeq=Math.max(lastSeq,Number(event.seq??0));return;
    }
    if(event.type==='WORK_MODE_CHANGED'){workMode=event.payload?.mode??'HORS_REUNION';configureProbe();window.dispatchEvent(new CustomEvent('eco:financial-work-mode',{detail:event.payload}));}
    const card=el('article',undefined,'item');
    card.append(row('Événement',event.type),row('Heure',event.at),row('Séquence',event.seq));
    if(event.payload?.operationType)card.append(row('Opération',event.payload.operationType));
    if(event.payload?.amount!==undefined)card.append(row('Montant',new Intl.NumberFormat('fr-CM').format(Number(event.payload.amount))+' '+String(event.payload.currency??'XAF')));
    eventsRoot?.prepend(card);while(eventsRoot?.children.length>12)eventsRoot.lastElementChild?.remove();
    if(['FINANCIAL_NOTICE','MEMBER_CONTROL','MEMBER_PROJECTION_UPDATED','MEMBER_ENVELOPE_READY','MEMBER_BUNDLE_READY','CONSENSUS_SELECTED','MANAGER_RESERVE','MEETING_UPDATE'].includes(event.type)){
      const detail=event.payload?.selectedValue!==undefined?' · '+String(event.payload.selectedValue):'';
      notify((event.type==='MEMBER_ENVELOPE_READY'?'Votre enveloppe privée de séance est prête':event.type==='MEMBER_PROJECTION_UPDATED'?'Votre situation financière vient d’être mise à jour':'Mise à jour financière en direct')+detail);
      try{window.dispatchEvent(new CustomEvent('eco:financial-live-update',{detail:event}));}catch{}
      try{if(typeof Notification!=='undefined'&&Notification.permission==='granted'&&document.visibilityState!=='visible')new Notification('Eco-System · Finance',{body:(event.type==='MEMBER_PROJECTION_UPDATED'?'Votre situation a été mise à jour.':'Une opération financière nécessite votre attention.')+detail});}catch{}
    }
    lastSeq=Math.max(lastSeq,Number(event.seq??0));
  };
  const signalKey=payload=>[payload?.kind??'',payload?.meetingId??'',payload?.membershipId??'',payload?.rubricId??''].join('|');
  const publishSignal=async(type,payload={})=>{
    if(!app.activeGroup())return{accepted:false,reason:'ACTIVE_GROUP_REQUIRED'};
    const actor=String(app.currentActor?.()??'');
    if(activeActor&&activeActor!==actor){closeSocket('account-change');lastSeq=0;lastSignalAt=0;pendingDraftSignals.clear();pendingPresenceSignals.clear();activeActor=actor;}
    const presenceKey=signalKey(payload);
    if(['CELL_FOCUS','TYPING'].includes(type)){
      // A user may start typing before the handshake completes. Keep only the
      // latest ephemeral state, briefly, and never queue its unvalidated amount.
      pendingPresenceSignals.set(presenceKey,{type,payload,expiresAt:Date.now()+3000});
      if(pendingPresenceSignals.size>32)pendingPresenceSignals.delete(pendingPresenceSignals.keys().next().value);
    }
    if(['CELL_BLUR','TYPING_STOP'].includes(type))pendingPresenceSignals.delete(presenceKey);
    if(['FINANCIAL_DRAFT','FINANCIAL_DRAFT_CLEAR'].includes(type))pendingDraftSignals.set(signalKey(payload),{type,payload});
    if(navigator.onLine===false)return{accepted:false,offline:true,queued:['FINANCIAL_DRAFT','FINANCIAL_DRAFT_CLEAR'].includes(type)};
    // A D1 budget block does not close or disable an already authorized live
    // socket: ephemeral typing carries no new D1 read or REST write.
    if(socket&&socket.readyState===WebSocket.OPEN){
      try{socket.send(JSON.stringify({type:'CLIENT_SIGNAL',eventType:type,payload}));pendingPresenceSignals.delete(presenceKey);if(['FINANCIAL_DRAFT','FINANCIAL_DRAFT_CLEAR'].includes(type))pendingDraftSignals.delete(signalKey(payload));return{accepted:true,transport:'websocket'};}catch{}
    }
    // Ephemeral presence/typing/draft traffic is WebSocket-only. Never
    // retry a D1-dependent ticket while the server explicitly forbids it.
    if(app.serverBudgetState?.().blocked)return{accepted:false,transport:'server-budget-wait',queued:['FINANCIAL_DRAFT','FINANCIAL_DRAFT_CLEAR'].includes(type)};
    if(wantConnection&&(!socket||socket.readyState>1)){reconnectAttempt=0;void connect();}
    return{accepted:false,transport:'websocket-pending',queued:['FINANCIAL_DRAFT','FINANCIAL_DRAFT_CLEAR'].includes(type)};
  };
  const connect=()=>{
    if(connectPromise)return connectPromise;
    if(!wantConnection||!app.activeGroup()||typeof WebSocket==='undefined'||navigator.onLine===false)return Promise.resolve();
    if(socket&&[WebSocket.CONNECTING,WebSocket.OPEN].includes(socket.readyState))return Promise.resolve();
    const requestedGroup=app.activeGroup(),requestedActor=String(app.currentActor?.()??'');
    clearTimers();try{socket?.close(1000,'reconnect');}catch{}socket=null;activeGroup=requestedGroup;activeActor=requestedActor;
    connectPromise=(async()=>{
      let ticketData;
      try{ticketData=await app.liveTicket?.();}
      catch(e){
        // A D1 outage/quota must not trigger an expensive legacy authenticated
        // upgrade on every user action. Legacy fallback is for older 404 APIs.
        const code=String(e instanceof Error?e.message:e);
        if(code!=='NOT_FOUND'&&code!=='HTTP_404')throw e;
      }
      if(!wantConnection||navigator.onLine===false||app.activeGroup()!==requestedGroup||String(app.currentActor?.()??'')!==requestedActor)return;
      // Legacy authenticated upgrade remains available if ticket issuance is not
      // configured yet; it costs D1 but avoids breaking an older deployment.
      const activeSocket=socket=new WebSocket(app.liveWebSocketUrl(lastSeq,String(ticketData?.ticket??'')));
      activeSocket.onopen=()=>{
        if(socket!==activeSocket)return;
        reconnectAttempt=0;app.markLiveTransportHealthy?.();
        // Re-announce only the latest draft state per cell after reconnect.
        for(const {type,payload} of pendingDraftSignals.values())try{socket.send(JSON.stringify({type:'CLIENT_SIGNAL',eventType:type,payload}));}catch{}
        pendingDraftSignals.clear();
        for(const {type,payload,expiresAt} of pendingPresenceSignals.values())if(expiresAt>Date.now())try{socket.send(JSON.stringify({type:'CLIENT_SIGNAL',eventType:type,payload}));}catch{}
        pendingPresenceSignals.clear();
        // A successful socket handshake proves the network has recovered.
        // Resume pending Outbox once, without heartbeat or periodic REST probes.
        window.dispatchEvent(new CustomEvent('eco:live-connected',{detail:{groupId:activeGroup}}));
        if(liveRoot)liveRoot.replaceChildren(row('Connexion','WebSocket connecté'),row('Groupe',activeGroup),row('Temps réel',conservationMode?'PUSH ÉVÉNEMENTIEL · zéro polling D1':'ACTIF · push événementiel'));
      };
      activeSocket.onmessage=e=>{
        if(socket!==activeSocket)return;
        try{
          const msg=JSON.parse(String(e.data));
          if(msg.type==='GROUP_LIVE_HELLO'){if(msg.reset)lastSeq=0;configureProbe();return;}
          if(msg.type==='GROUP_LIVE_REPLAY_END'){eventQueue=eventQueue.then(async()=>{lastSeq=Math.max(lastSeq,Number(msg.scannedCursor??lastSeq));if(msg.hasMore)await catchUp();}).catch(showError);return;}
          if(msg.type==='CELL_PRIORITY'&&msg.row&&activeGroup===app.activeGroup()&&activeActor===app.currentActor()){
            window.dispatchEvent(new CustomEvent('eco:cell-priority',{detail:msg}));return;
          }
          if(msg.type==='GROUP_LIVE_SIGNAL'&&msg.event){dispatchEphemeralSignal(msg.event);return;}
          if(msg.type==='GROUP_LIVE_EVENT'&&msg.event){
            eventQueue=eventQueue.then(async()=>{
              if(activeSocket!==socket||app.activeGroup()!==requestedGroup||String(app.currentActor?.()??'')!==requestedActor)return;
              if(msg.event.targetUserId&&msg.event.targetUserId!==requestedActor)return;
              const seq=Number(msg.event.seq??0);
              // Sequence IDs are global to the group, but private notifications
              // are delivered only to their target. A jump (e.g. 2 -> 5) is
              // therefore NORMAL for another manager, not lost transport data.
              // WebSocket preserves ordered delivery; on a real disconnect the
              // hub replays only authorized events strictly after lastSeq.
              // Closing here trapped users in a four-retry offline cycle.
              if(Number.isSafeInteger(seq)&&seq>lastSeq){await app.receiveFinancialLiveEvent?.({...msg.event,groupId:requestedGroup});if(app.activeGroup()!==requestedGroup||String(app.currentActor?.()??'')!==requestedActor)return;renderEvent(msg.event);dispatchDurableEvent(msg.event);}
            }).catch(e=>{showError(e);closeSocket('durable-receive-failed');scheduleReconnect();});
          }
        }catch{}
      };
      activeSocket.onclose=()=>{
        // A closed old socket must not null a fresh one after a network switch.
        if(socket!==activeSocket)return;
        socket=null;
        try{window.dispatchEvent(new CustomEvent('eco:live-disconnected',{detail:{groupId:activeGroup}}));}catch{}
        if(liveRoot)liveRoot.append(row('Canal','Déconnecté · reconnexion automatique'));
        scheduleReconnect();
      };
      activeSocket.onerror=()=>{if(socket===activeSocket&&liveRoot)liveRoot.append(row('WebSocket','Interruption détectée · aucune boucle de polling'));};
    })().catch(e=>{showError(e);scheduleReconnect();}).finally(()=>{connectPromise=null;});
    return connectPromise;
  };

  const deniedObservatoryActors=new Set();
  const renderFounderObservatory=async()=>{
    const panel=document.getElementById('founderObservatoryPanel'),stats=document.getElementById('founderObservatoryStats'),list=document.getElementById('founderObservatoryList');
    if(!panel||!stats||!list)return;
    const actor=String(app.currentActor?.()??'');
    if(deniedObservatoryActors.has(actor))return;
    try{
      const data=await app.founderLearningObservatory(5);
      panel.hidden=false;stats.replaceChildren();list.replaceChildren();
      for(const [n,label] of [[data.stats?.pseudonymousGroups??0,'Groupes pseudonymes'],[data.stats?.sanitizedSignals??0,'Signaux autorisés'],[data.stats?.discoveries??0,'Découvertes ≥ 5 groupes']]){
        const d=el('div',undefined,'metric');d.append(el('strong',String(n)),el('span',label));stats.append(d);
      }
      if(!(data.discoveries??[]).length)list.append(el('p','Pas encore assez de groupes pour afficher une découverte collective.','hint'));
      for(const d of data.discoveries??[]){
        const a=el('article',undefined,'item');a.append(el('strong',d.key+' · '+d.value),row('Catégorie',d.category),row('Groupes concordants',d.supportingGroups),row('Confiance moyenne',Math.round(Number(d.averageConfidence)*100)+'%'),row('Dernière observation',d.lastSeenAt));list.append(a);
      }
    }catch(e){
      panel.hidden=true;stats.replaceChildren();list.replaceChildren();
      if(e instanceof Error&&(['FOUNDER_TEAM_ONLY','FORBIDDEN_SCOPE'].includes(e.message)||e.message.includes('403')))deniedObservatoryActors.add(actor);
      else showError(e);
    }
  };

  const renderMemories=async()=>{
    if(!memoryRoot||!app.activeGroup())return;memoryRoot.replaceChildren();
    const memories=await app.conciergeMemories();
    if(!memories.length){memoryRoot.append(el('p','Aucune mémoire confirmée. L’assistant peut fonctionner sans mémoire et apprendre progressivement.','hint'));return;}
    for(const m of memories.slice(0,30)){
      const a=el('article',undefined,'item');a.append(el('strong',m.key),row('Valeur',m.value),row('Source',m.sourceRef),row('Confiance',Math.round(Number(m.confidence)*100)+'%'),row('Portée',m.privacy+(m.collectiveEligible?' · collectif autorisé':'')));memoryRoot.append(a);
    }
  };

  const refresh=async()=>{
    const group=app.activeGroup();if(!group){closeSocket();passportRoot.replaceChildren(el('p','Sélectionnez un groupe.','hint'));dnaRoot?.replaceChildren();liveRoot?.replaceChildren();memoryRoot?.replaceChildren();return;}
    const actor=String(app.currentActor?.()??'');
    if((activeGroup&&activeGroup!==group)||(activeActor&&activeActor!==actor)){closeSocket();lastSeq=0;lastSignalAt=0;pendingDraftSignals.clear();pendingPresenceSignals.clear();eventsRoot?.replaceChildren();}
    activeGroup=group;activeActor=actor;
    // Finance push must not depend on unrelated identity/concierge D1 reads.
    // A quota-limited request must never prevent managers from receiving writes.
    if(conservationMode&&(!socket||socket.readyState>1))connect();
    // A financial mutation must not fan out into five unrelated D1 reads.
    // Those optional panels are only needed while viewing Settings, not when
    // opening a group, saving a cell, restoring offline, or resuming Live.
    if(!document.getElementById('view-settings')?.classList.contains('active'))return;
    try{
      const [passport,dna]=await Promise.all([app.groupIdentityPassport(),app.conciergeProfile()]);
      passportRoot.replaceChildren(row('Code identitaire',passport.publicCode),row('Empreinte identité',passport.identityFingerprint),row('Empreinte règles',passport.rulesFingerprint),row('Rubriques',passport.rubricCount),row('Sécurité','Identifiant public, jamais un secret d’accès'));
      dnaRoot?.replaceChildren(row('Algorithme',dna.algorithmId),row('Empreinte mémoire',dna.memoryFingerprint),row('Mémoire privée',dna.privateMemoryCount),row('Mémoire partageable',dna.shareableMemoryCount),row('Confiance moyenne',Math.round(Number(dna.confidenceAverage)*100)+'%'),row('Politique','Conseil + règles ; aucune finance autonome'));
      const preferenceStatus=document.getElementById('commercialPreferenceStatus');
      try{
        // Viewing Settings is a read. Issuing an opaque token requires the explicit button.
        const context=await app.commercialPreferenceContext();
        preferenceStatus?.replaceChildren(
          row('Profil bêta','BETA_OPEN · actif pour tous'),
          row('Apprentissage collectif','Actif · catégories non sensibles seulement'),
          row('Communautés & partenaires','Actifs'),
          row('Profil first-party','Lecture seule · connexion sur demande'),
          row('Affinités sûres',context.affinities?.length??0)
        );
      }catch(e){
        preferenceStatus?.replaceChildren(row('Profil bêta','BETA_OPEN'),row('Profil first-party','En attente de synchronisation'));
      }
      if(conservationMode){
        liveRoot?.replaceChildren(row('Live Ledger','PUSH ÉVÉNEMENTIEL · mode gratuit'),row('Coût D1','Aucun polling automatique'),row('Déclencheurs','frappe · brouillon · validation · reconnexion'));
        if(!socket||socket.readyState>1)connect();
      }else try{
        const health=await app.liveHealth();liveRoot?.replaceChildren(row('Live Ledger',health.enabled?'ACTIF':'INACTIF'),row('Objets connectés',health.webSockets??0),row('Dernière séquence',health.latest??0),row('Code groupe',health.groupCode??passport.publicCode));
        if(health.enabled&&(!socket||socket.readyState>1))connect();
      }catch(e){liveRoot?.replaceChildren(row('Live Ledger','Non disponible sur ce déploiement'),row('Fallback','Outbox offline + actualisation manuelle'));}      
      await renderMemories();
      await renderFounderObservatory();
    }catch(e){showError(e);}
  };

  window.addEventListener('eco:view-changed',event=>{
    if(event?.detail?.view==='settings')void refresh();
  });
  window.addEventListener('online',()=>{if(wantConnection){reconnectAttempt=0;connect();}});
  // Android may retain navigator.onLine=true while switching Wi-Fi/data. React
  // only to a change of connection TYPE, never to RTT/downlink fluctuations.
  // No active network probe, heartbeat, or idle D1 traffic is introduced.
  const networkInfo=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
  // effectiveType (2g/3g/4g) is a bandwidth estimate and can oscillate at
  // rest; it must NOT churn WebSockets. Only the physical interface matters.
  const networkTypeOf=()=>String(networkInfo?.type??'');
  let previousNetworkType=networkTypeOf();
  networkInfo?.addEventListener?.('change',()=>{
    const next=networkTypeOf();if(next===previousNetworkType)return;previousNetworkType=next;
    if(!wantConnection||navigator.onLine===false)return;
    closeSocket('network-interface-change');reconnectAttempt=0;void connect();
  });
  window.addEventListener('eco:server-budget-expired',()=>{if(wantConnection&&navigator.onLine!==false){reconnectAttempt=0;void connect();}});
  window.addEventListener('eco:local-mutation',()=>{if(wantConnection&&navigator.onLine!==false&&(!socket||socket.readyState>1)){reconnectAttempt=0;connect();}});
  window.addEventListener('offline',()=>{
    closeSocket('offline');reconnectAttempt=0;
    try{window.dispatchEvent(new CustomEvent('eco:live-disconnected',{detail:{groupId:activeGroup,offline:true}}));}catch{}
    if(liveRoot)liveRoot.append(row('Réseau','Hors ligne · outbox active'));
  });
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&wantConnection&&(!socket||socket.readyState!==WebSocket.OPEN)){reconnectAttempt=0;connect();}});
  document.getElementById('commercialPreferenceConnectBtn')?.addEventListener('click',event=>void(async()=>{
    const button=event.currentTarget,group=app.activeGroup(),actor=String(app.currentActor?.()??'');
    if(!group||button.disabled)return;button.disabled=true;
    try{await app.ensureCommercialPreferenceCookie();if(group!==app.activeGroup()||actor!==String(app.currentActor?.()??''))return;notify(document.documentElement.lang==='en'?'Preference profile connected.':'Profil de préférences connecté.');await refresh();}
    catch(error){if(group===app.activeGroup()&&actor===String(app.currentActor?.()??''))showError(error);}
    finally{button.disabled=false;}
  })());
  document.getElementById('refreshPassportBtn')?.addEventListener('click',()=>void (async()=>{try{await app.groupIdentityPassport(true);notify('Passeport identitaire rafraîchi.');await refresh();}catch(e){showError(e);}})());
  document.getElementById('conciergeMemoryForm')?.addEventListener('submit',e=>{e.preventDefault();void (async()=>{try{
    await app.learnConciergeMemory({category:value('conciergeMemoryCategory'),key:value('conciergeMemoryKey'),value:value('conciergeMemoryValue'),sourceRef:value('conciergeMemorySource'),confidence:Number(value('conciergeMemoryConfidence')||0),privacy:value('conciergeMemoryPrivacy'),visibility:value('conciergeMemoryVisibility')});
    notify('Nouvel apprentissage ajouté à la mémoire du groupe.');document.getElementById('conciergeMemoryValue').value='';document.getElementById('conciergeMemorySource').value='';await refresh();
  }catch(err){showError(err);}})();});

  return{refresh,publishSignal,disconnect:()=>{wantConnection=false;closeSocket('manual');},reconnect:()=>{reconnectAttempt=0;wantConnection=true;connect();}};
}

