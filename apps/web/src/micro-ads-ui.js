const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(className)n.className=className;return n;};
const dt=v=>v?new Date(String(v)).toLocaleString('fr-FR'):'—';

export function mountMicroAdsUI({app,goBoard=()=>{},isManager=()=>false,notify=()=>{},showError=()=>{}}={}){
  const anchor=document.getElementById('communityHub')?.closest('section')??document.querySelector('#view-ecosystem');if(!anchor||document.getElementById('microAdsCenter'))return{refresh:async()=>{},open:()=>{}};
  const root=el('details',undefined,'panel');root.id='microAdsCenter';root.setAttribute('aria-label','Micro-annonces · Je cherche / Je propose');root.append(el('summary','J’ai / Je veux · Je cherche / Je propose'));
  root.append(el('p','Les réponses sont classées dès la publication. Ces annonces ne sont ni publicité AdManager ni transaction. Le lien vers le Marketplace est facultatif.','truth-notice'));
  const form=document.createElement('form');form.className='form-grid';form.innerHTML='<label>Type<select name="type"><option value="SEEK">Je cherche</option><option value="OFFER">Je propose</option></select></label><label>Catégorie<input name="category" maxlength="120" required></label><label class="full">Texte court<textarea name="text" maxlength="700" rows="2" required></textarea></label><label>Localité<input name="locality" required placeholder="Quartier / village / ville"></label><label>Contact<select name="contactMode"><option value="CHAT">Discussion sur Eco</option><option value="CONSENTED_REF">Référence consentie</option></select></label><label>Référence contact<input name="contactRef" placeholder="Seulement si consentie"></label><label>Durée<select name="durationDays"><option value="7">7 jours</option><option value="14">14 jours</option><option value="30">30 jours</option></select></label><button class="primary">Créer le brouillon</button>';
  const filters=document.createElement('form');filters.className='inline-form';filters.innerHTML='<input name="locality" placeholder="Filtrer localité"><select name="type"><option value="">Tous</option><option value="SEEK">Je cherche</option><option value="OFFER">Je propose</option></select><button class="secondary">Filtrer</button>';
  const audience=el('label','Qui pourra voir cette annonce ?');const selector=el('select');selector.name='audience';selector.required=true;audience.append(selector);form.prepend(audience);
  const opt=(box,v,label)=>{const option=el('option',label);option.value=v;box.append(option);};
  const resetAudience=()=>{selector.replaceChildren();if(app.activeGroup())opt(selector,'GROUP','Mon groupe uniquement');else opt(selector,'','Choisir une audience');opt(selector,'ECO','Toutes les personnes inscrites sur Eco');};
  const alertBox=el('div',undefined,'stack');alertBox.hidden=true;alertBox.setAttribute('aria-live','polite');
  document.querySelector('#view-inbox')?.prepend(alertBox);
  const summary=root.querySelector('summary'),heading='J’ai / Je veux · Je cherche / Je propose';
  const focus=el('select'),sort=el('select');focus.setAttribute('aria-label','Réponses à une annonce');sort.setAttribute('aria-label','Ordre des annonces');
  for(const [id,name] of [['score','Pertinence'],['recent','Plus récentes'],['comments','Plus commentées'],['likes','Plus aimées'],['views','Plus vues']])opt(sort,id,name);
  filters.prepend(focus,sort);
  const list=el('div',undefined,'stack');list.setAttribute('aria-live','polite');root.append(form,filters,list);anchor.insertAdjacentElement('afterend',root);
  const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){showError(e);}finally{b.disabled=false;}};return b;};
  let records=[],circles=[],epoch=0,area='',chosen='',query='',kind='',fetching=0;
  const context=()=>JSON.stringify([app.currentActor(),app.activeGroup()]);
  const clearForContext=(force=false)=>{if(!force&&area===context())return;epoch++;fetching++;records=[];circles=[];chosen=query=kind='';list.replaceChildren();form.reset();filters.reset();resetAudience();recover.hidden=forget.hidden=true;saved.textContent='';alertBox.replaceChildren();alertBox.hidden=true;summary.textContent=heading;area=context();};
  const scope=r=>r.audience==='GROUP'?'Mon groupe':r.audience==='ECO'?'Tout Eco':circles.find(x=>x.id===r.communityId)?.name??'Communauté';
  const canonical=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  const respond=async(r,data)=>{if(area!==context())return;await app.respondToAd(r.id,data);await refresh();};
  const saved=el('p','','hint');saved.setAttribute('role','status');
  const keep=button('Conserver sur cet appareil',async()=>{
    if(area!==context())return;
    const data=Object.fromEntries(new FormData(form));if(!data.text&&!data.category)return;
    await app.keepAdDraft(data);saved.textContent='Brouillon local conservé. Les coordonnées restent à renseigner avant la publication.';recover.hidden=forget.hidden=false;
  });
  const recover=button('Reprendre mon brouillon local',async()=>{
    const scope=context(),draft=await app.localAdDraft();if(!draft||scope!==context())return;
    if(form.elements.text.value&&!confirm('Remplacer le texte en cours par le brouillon enregistré ?'))return;
    form.reset();for(const name of ['text','category','type','locality','durationDays'])form.elements.namedItem(name).value=draft[name]??'';
    selector.value=draft.audience;if(selector.selectedIndex<0)selector.value='';
    saved.textContent='Brouillon repris. Vérifiez l’audience et les coordonnées avant de continuer.';
  });
  const forget=button('Effacer le brouillon local',async()=>{
    if(!confirm('Effacer uniquement le brouillon de cette annonce sur cet appareil ?'))return;
    await app.keepAdDraft(null);recover.hidden=forget.hidden=true;saved.textContent='Brouillon local effacé.';
  },'link-btn');
  const checkDraft=async()=>{const scope=context();recover.hidden=forget.hidden=true;
    try{const d=await app.localAdDraft();if(scope===context())recover.hidden=forget.hidden=!d;}catch{}};
  recover.hidden=forget.hidden=true;form.append(keep,recover,forget,saved);
  const alerts=()=>{
    const match=records.filter(x=>x.newMatch).length,reply=records.filter(x=>x.newResponse).length;
    summary.textContent=heading+(match+reply?' · '+(match+reply)+' à lire':'');
    alertBox.replaceChildren();alertBox.hidden=!match&&!reply;
    if(match||reply)alertBox.append(button('J’ai / Je veux · '+match+' correspondance(s) et '+reply+' discussion(s) à lire',async()=>{
      chosen='new';query=kind='';filters.reset();goBoard();root.open=true;await refresh();root.scrollIntoView({block:'start'});
    },'primary'));
  };
  const render=()=>{
    alerts();list.replaceChildren();focus.replaceChildren();opt(focus,'','Toutes les annonces');opt(focus,'new','Alertes à lire');opt(focus,'mine','Mes annonces');opt(focus,'match','Mes correspondances');
    for(const r of records.filter(x=>x.own&&x.state==='PUBLISHED'))opt(focus,r.id,'Réponses · '+r.category+' · '+r.text.slice(0,32));
    focus.value=chosen;if(focus.selectedIndex<0){chosen='';focus.value='';}
    const best=r=>r.matches.find(x=>x.id===chosen)??r.matches[0];
    const key=r=>sort.value==='score'?best(r)?.score??0:sort.value==='comments'?r.comments.length:sort.value==='recent'?0:Number(r[sort.value]);
    const shown=records.filter(r=>(!query||canonical(r.locality).includes(canonical(query)))&&(!kind||r.type===kind)&&(!chosen||(chosen==='new'?r.newMatch||r.newResponse:chosen==='mine'?r.own:chosen==='match'?r.matches.length:r.matches.some(m=>m.id===chosen))));
    shown.sort((a,b)=>key(b)-key(a)||String(b.publishedAt).localeCompare(String(a.publishedAt)));
    if(!navigator.onLine)list.append(el('p','Copie enregistrée. Vous pouvez préparer une nouvelle annonce hors ligne.','hint'));
    if(!shown.length){list.append(el('p',chosen?'Aucune réponse pour ce filtre. Les nouvelles correspondances apparaîtront dans vos alertes.':'Aucune annonce visible avec ces critères.','hint'));if(chosen)list.append(button('Voir toutes les annonces',()=>{chosen=query=kind='';filters.reset();render();}));}
    for(const r of shown){
      const c=el('article',undefined,'item'),state=r.state,type=r.type,own=r.own,live=state==='PUBLISHED',actions=el('div',undefined,'actions');
      c.append(el('strong',(type==='OFFER'?'J’ai · ':'Je veux · ')+r.category),el('span',(live?scope(r):'Brouillon · '+scope(r))+(own?' · Moi':''),'pill'),el('p',r.text),el('p',r.locality+' · expire '+dt(r.expiresAt),'hint'));
      if(best(r))c.append(el('p',(r.newMatch?'Nouvelle correspondance · ':'Correspondance · ')+best(r).why,'truth-notice'));
      if(r.linked)c.append(el('p','Annonce reliée au Marketplace.','hint'));
      if(own&&!live)actions.append(button('Publier · '+scope(r),async()=>{
        if(!confirm('Publier pour cette audience ? '+scope(r)+(r.contact?'\nContact visible · '+r.contact:'')))return;
        await app.microAdAction(r.id,'publish');chosen=r.id;query=kind='';filters.reset();notify('Annonce publiée. Voici les réponses déjà disponibles.');await refresh();
      },'primary'));
      if(live){
        c.append(el('span',r.views+(r.views===1?' vue':' vues')+' · '+r.likes+(r.likes===1?' avis favorable':' avis favorables')+' · '+r.comments.length+(r.comments.length===1?' commentaire':' commentaires'),'hint'));
        if(own)actions.append(button('Réponses · '+records.filter(x=>x.matches.some(y=>y.id===r.id)).length,()=>{chosen=r.id;query=kind='';filters.reset();render();}));
        else actions.append(button(r.liked?'Retirer mon avis favorable':'J’aime',()=>respond(r,{kind:'LIKE',active:!r.liked})));
        const thread=el('details');thread.append(el('summary',r.newResponse?'Nouvelle réponse · ouvrir la discussion':'Voir le contact et la discussion'));
        if(r.contact)thread.append(el('p','Contact partagé · '+r.contact));
        for(const m of r.comments)thread.append(el('p',(m.own?'Moi':m.author?'Auteur':'Participant')+' · '+dt(m.at)+' — '+m.text));
        const reply=el('textarea');reply.maxLength=420;reply.rows=2;reply.setAttribute('aria-label','Votre commentaire');reply.placeholder='Réponse visible par la même audience';
        thread.append(reply,button('Commenter',async()=>{const text=reply.value.trim();if(!text)return;await respond(r,{kind:'COMMENT',text});notify('Commentaire publié.');}));
        thread.addEventListener('toggle',async()=>{if(!thread.open||area!==context()||r.viewed||own&&!r.newResponse)return;try{await app.respondToAd(r.id,{kind:own?'READ':'VIEW'});r.viewed=true;r.newMatch=r.newResponse=false;alerts();}catch(e){showError(e);}});
        c.append(thread);
        if(!own)actions.append(button('Signaler',async()=>{const text=prompt('Motif du signalement')?.trim();if(!text)return;if(r.audience==='GROUP')await app.microAdAction(r.id,'report',{reason:text});else await app.respondToAd(r.id,{kind:'REPORT',text});notify('Signalement enregistré pour revue.');},'link-btn'));
      }
      if(own||isManager()&&r.audience==='GROUP'){
        const mayLink=r.audience==='GROUP'&&(type==='OFFER'||isManager());
        if(['DRAFT','PUBLISHED'].includes(state)&&!r.linked&&mayLink){const link=el('button','Relier au Marketplace','secondary');link.type='button';link.onclick=()=>void(async()=>{const quantity=Number(prompt('Quantité / capacité','1'));if(!Number.isFinite(quantity)||quantity<=0)return;const unit=prompt('Unité','unité')?.trim();if(!unit)return;const input={quantity,unit};if(type==='OFFER'){const p=prompt('Prix unitaire facultatif (XAF)','')?.trim();if(p)input.unitPrice=Number(p);input.evidenceRef=prompt('Preuve / référence facultative','')?.trim()||undefined;}else{const needed=prompt('Date besoin facultative (YYYY-MM-DD)','')?.trim();if(needed)input.neededBy=new Date(needed+'T12:00:00').toISOString();}await app.microAdAction(r.id,'promote',input);notify(type==='OFFER'?'Offre reliée au Marketplace.':'Besoin collectif relié au Marketplace par un responsable.');await refresh();})().catch(showError);actions.append(link);}
        if(type==='SEEK'&&!isManager())c.append(el('p','Cette micro-annonce personnelle reste distincte d’un besoin collectif du groupe.','hint'));
        actions.append(button('Clore',async()=>{if(!confirm('Clore cette annonce et retirer ses correspondances ?'))return;await app.microAdAction(r.id,'close');chosen='';await refresh();},'link-btn'));
      }
      c.append(actions);list.append(c);
    }
  };
  const refresh=async()=>{
    if(area!==context())clearForContext();
    const token=++fetching,identity=context(),version=epoch;
    try{
      const items=(await app.microAdBoard()).filter(x=>x.state==='DRAFT'||Date.parse(x.expiresAt)>Date.now());if(token!==fetching||identity!==context()||version!==epoch)return;
      records=items;if(root.open)render();else alerts();
    }catch(e){if(token!==fetching)return;alertBox.replaceChildren();alertBox.hidden=true;list.replaceChildren(el('p','Connexion requise pour actualiser les annonces. Votre saisie est conservée.','hint'),button('Réessayer',refresh));}
  };
  const loadCircles=async()=>{const version=epoch,identity=context();try{const items=await app.myInterestCommunities();if(version!==epoch||identity!==context())return;circles=items;const selected=selector.value;resetAudience();for(const x of circles)opt(selector,'circle:'+x.id,'Communauté · '+x.name);selector.value=selected;if(root.open&&records.length)render();}catch{ /* A failed membership check never broadens the audience. */ }};
  form.onsubmit=e=>void(async()=>{e.preventDefault();const fd=new FormData(form),v=selector.value;if(!v||area!==context())return;const community=v.startsWith('circle:');if(navigator.onLine===false){await keep.onclick();return;}const send=form.querySelector('button');send.disabled=true;
    try{await app.createMicroAd({type:String(fd.get('type')),audience:community?'COMMUNITY':v,communityId:community?v.slice(7):undefined,category:String(fd.get('category')||''),text:String(fd.get('text')||''),locality:String(fd.get('locality')||''),contactMode:String(fd.get('contactMode')),contactRef:String(fd.get('contactRef')||'')||undefined,durationDays:Number(fd.get('durationDays')||7)});form.reset();chosen='mine';kind=query='';filters.reset();notify('Brouillon créé. Vérifiez le contenu et l’audience avant de publier.');await refresh();}catch(err){showError(err);}finally{send.disabled=false;}})();
  filters.onsubmit=e=>{e.preventDefault();const fd=new FormData(filters);query=canonical(fd.get('locality'));kind=String(fd.get('type')||'');chosen=focus.value;void refresh();};
  sort.onchange=render;focus.onchange=()=>{chosen=focus.value;render();};
  root.addEventListener('toggle',()=>{if(root.open){void checkDraft();void refresh();void loadCircles();}});
  if(location.hash==='#microAdsCenter'&&document.querySelector('#view-ecosystem.active'))root.open=true;
  document.addEventListener('eco:group-context-changed',()=>{clearForContext();if(root.open){void refresh();void loadCircles();}});
  window.addEventListener('online',()=>{if(root.open||document.querySelector('#view-inbox.active'))void refresh();});
  clearForContext();
  return{refresh,clearForContext,open:()=>{root.open=true;root.scrollIntoView({behavior:'smooth',block:'start'});void refresh();}};
}
