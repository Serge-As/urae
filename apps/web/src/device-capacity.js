// Estimates concern the site's origin, not the capacity of a phone's disk.
// Only operations in this identity, tenant and selected group are counted here.
export function deviceCapacity(estimate,items,identity,drafts=0){
 const {actor,tenant,group}=identity,usage=estimate?.usage,quota=estimate?.quota;
 const known=Number.isFinite(usage)&&usage>=0&&Number.isFinite(quota)&&quota>0;
 const available=known?Math.max(0,quota-usage):null;
 const pending=items.filter(x=>x.actorId===actor&&x.tenantId===tenant&&!['CONFIRMED','CANCELLED'].includes(x.status));
 const rows=pending.filter(x=>group&&String(x.payload?.groupId??'')===group);
 const oldest=rows.map(x=>Date.parse(x.createdAt)).filter(Number.isFinite).sort((a,b)=>a-b)[0];
 return {available,usage:known?usage:null,quota:known?quota:null,low:known&&available<5*1024*1024,pending:rows.length,
   blocked:rows.filter(x=>x.status==='FAILED'||x.status==='CONFLICT').length,oldest,drafts,
   outside:pending.length-rows.length,queuedBytes:new TextEncoder().encode(rows.map(x=>JSON.stringify(x)).join('\n')).length};
}

export function capacityPanel({app,group,el,tx:t,navigate,draftCount}){
 const box=el('section',undefined,'eco-capacity'),identity={group:group?.id,actor:app.currentActor(),tenant:app.currentTenant()};
 box.id='ecoCapacity';box.append(el('h3',t('Espace et opérations à préserver','Storage and unsent changes')));
 const message=el('div');message.setAttribute('role','status');
 const links=el('div',undefined,'actions'),store=navigator.storage;
 const button=(text,fn)=>{
   const b=el('button',text,'secondary');b.type='button';
   b.onclick=async()=>{if(!current()||b.disabled)return;b.disabled=true;
     try{await fn()}catch{if(current())message.textContent=t('Lecture impossible. Vos données restent sur cet appareil.','Check failed. Your data stays on the device.')}finally{b.disabled=false}};
   links.append(b);return b;
 };
 const current=()=>box.isConnected&&identity.actor===app.currentActor()&&identity.tenant===app.currentTenant()&&(identity.group||'')===(app.activeGroup()||'');
 const size=n=>n==null?'—':n<1024?n+t(' octets',' bytes'):n<1048576?(n/1024).toFixed(1)+t(' Ko',' KB'):(n/1048576).toFixed(1)+t(' Mo',' MB');
 let ticket=0;
 const check=async()=>{
   const epoch=++ticket;
   const parts=await Promise.allSettled([Promise.resolve().then(()=>store?.estimate?.()),Promise.resolve().then(()=>store?.persisted?.())]);
   if(!current()||epoch!==ticket)return;
   const x=deviceCapacity(parts[0].value,app.outboxItems(),identity,draftCount?.()??0),persistent=parts[1].value;
   message.replaceChildren();
   const row=(text,warn=false)=>message.append(el('p',text,warn?'truth-notice':'hint'));
   if(x.available==null)row(t('Le navigateur ne fournit pas de quota fiable.','No reliable estimate from this browser.'));
   else{
     const meter=el('meter');meter.max=x.quota;meter.value=Math.min(x.quota,x.usage);meter.setAttribute('aria-label',t('Espace occupé','Storage used'));message.append(meter);
     row(t('Espace estimé pour Eco sur cet appareil · ','Estimated site storage · ')+size(x.usage)+' / '+size(x.quota)+t(' · disponible ',' · available ')+size(x.available),x.low);
   }
   if(x.low)row(t('Moins de 5 Mo estimés. Sauvegardez le groupe avant de libérer de la place ailleurs. Gardez les données du site.','Less than 5 MB estimated. Back up first and free space elsewhere. Keep site data.'),true);
   row(persistent===true?t('Stockage persistant accordé. Conservez aussi une copie externe.','Persistent storage granted. Also keep an external copy.'):t('Persistance non confirmée. Une suppression des données du navigateur peut effacer les changements locaux.','Persistence unconfirmed. Clearing browser data may remove local changes.'));
   protect.hidden=persistent===true||typeof store?.persist!=='function';
   if(group){
     row(group.name+' · '+x.pending+t(' en attente dont ',' pending including ')+x.blocked+t(' à examiner',' needing review')+' · '+size(x.queuedBytes)+(x.oldest?t(' · depuis le ',' · since ')+new Date(x.oldest).toLocaleString():''),x.blocked>0);
     row(t('Eco Vault couvre les opérations du groupe en attente, ses copies locales, son journal et les clés Relay. Les simulations privées, pièces externes et brouillons non validés sont à conserver séparément.','Eco Vault includes pending group entries, local records, journal and Relay keys. Keep private scenarios, external files and unconfirmed drafts separately.'));
     if(x.drafts)row(x.drafts+t(' saisies non validées dans cette fenêtre. Revenez à la feuille avant de la fermer.',' unsaved cells in this window. Review the sheet before closing it.'),true);
   }
   if(x.outside)row(x.outside+t(' opérations hors de cette sauvegarde. Vérifiez aussi les autres groupes de ce compte.',' changes outside this backup. Check other groups on this account too.'),true);
 };
 button(t('Mesurer l’espace et la file','Check storage and queue'),check).id='ecoCapacityRead';
 const protect=button(t('Demander la conservation sur cet appareil','Request persistent storage'),async()=>{await store.persist();await check()});protect.hidden=true;
 if(group){
   button(t('Sauvegarder ou vérifier une copie','Back up or inspect a copy'),()=>navigate('relay',{anchor:'ecoVaultPanel',force:true})).id='ecoCapacityVault';
   button(t('Voir les opérations à synchroniser','View changes to sync'),()=>navigate('inbox',{anchor:'ecoSyncQueue',force:true}));
 }
 box.append(message,links);return box;
}
