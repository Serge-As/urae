// Server grants only. Local timers paint a deadline, never authorise a posting.
export function watchCellPriority({app,selector,name,notify,t}) {
  const active=new Map(),waiting=new Set();
  const scope=()=>JSON.stringify([app.currentActor(),app.activeGroup()]);
  const key=p=>JSON.stringify([p.meetingId,p.membershipId,p.rubricId]);
  let timer,owner=scope();
  const paint=(node,row)=>{
    const field=node.querySelector('.cell-target-input');
    if(!field)return;
    const peer=row&&row.actorId!==String(app.currentActor());
    if(peer){
      if(!field.readOnly){field.dataset.priorityReadOnly='1';field.readOnly=true;}
      node.dataset.priorityBusy='1';
    }else{
      if(field.dataset.priorityReadOnly){delete field.dataset.priorityReadOnly;if(!node.dataset.memberReviewBlocked)field.readOnly=false;}
      delete node.dataset.priorityBusy;
    }
    let status=node.querySelector('.eco-priority');
    if(!row){status?.remove();return;}
    if(!status){
      status=document.createElement('small');status.className='eco-priority';status.setAttribute('role','timer');
      node.querySelector('.cell-status-rail')?.prepend(status);
    }
    const seconds=Math.max(1,Math.ceil((row.deadline-performance.now())/1000));
    const label=peer?name(row.actorId):t('Vous','You');
    status.textContent=label+' · '+seconds+' s';
    status.title=label+t(' a la priorité. Libération après 12 secondes sans saisie ou dès validation.',' has priority. Released after 12 seconds of inactivity or on confirmation.');
  };
  const tick=()=>{
    clearTimeout(timer);
    const next=scope(),changed=next!==owner;owner=next;
    for(const [k,row] of active){
      const expired=changed||performance.now()>=row.end;
      if(expired){
        active.delete(k);
        if(waiting.delete(k)&&!changed)notify(t('La cellule est libre. Vérifiez le montant avant de saisir.','Cell available. Check the amount before editing.'));
      }
      for(const node of document.querySelectorAll(selector(row)))paint(node,expired?null:row);
    }
    if(active.size)timer=setTimeout(tick,400);
  };
  window.addEventListener('eco:cell-priority',({detail:{row,now}})=>{
    if(owner!==scope())tick();
    if(!row?.meetingId||!row.membershipId||!row.rubricId||!Number.isFinite(now)||!Number.isFinite(row.expires))return;
    const current=performance.now();
    active.set(key(row),{...row,end:current+Math.max(0,row.expires-now),deadline:current+Math.max(0,row.started+20000-now)});
    tick();
  });
  const blocked=node=>{
    if(owner!==scope())tick();
    const k=key(node.dataset),row=active.get(k);
    if(!row||row.end<=performance.now()||row.actorId===String(app.currentActor()))return false;
    if(!waiting.has(k))notify(name(row.actorId)+t(' saisit déjà ce montant. Une autre rubrique reste disponible.',' is already editing. A different column is available.'));
    waiting.add(k);return true;
  };
  const bind=node=>{
    if(owner!==scope())tick();
    const row=active.get(key(node.dataset));
    if(row)paint(node,row);
    for(const type of ['pointerdown','beforeinput','click'])node.addEventListener(type,e=>{
      if(e.target.closest('.cell-status-rail,.cell-current,.cell-badges'))return;
      if(blocked(node)){e.preventDefault();e.stopImmediatePropagation();}
    },true);
  };
  return {blocked,bind};
}
