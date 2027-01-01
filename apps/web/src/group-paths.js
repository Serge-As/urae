import {validateLaunchRubrics,simulateRubricPlan} from '../../../packages/rubrics/src/launch-config.js';
import {hasManagerRole} from '../../../packages/contracts/src/index.js';
const nameKey=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
const el=(t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;return n;};
const fmt=n=>n.toLocaleString('fr-FR')+' F';
const franc=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>{
 const raw=String(v).trim();if(!/^\d+$/.test(raw)||!Number.isSafeInteger(+raw)||+raw<min||+raw>max)throw Error('NUMBER');return +raw;
};
export function prepareGroup(values,groups=[]){
 const name=values.name.trim(),t=values.kind==='rotating_tontine',resume=values.origin==='IMPORT_EXISTING';
 if(!name||name.length>120||!values.rubric.trim())throw Error('NAME');
 if(groups.some(g=>nameKey(g.name)===nameKey(name)))throw Error('EXISTS');
 const count=franc(values.people,1,100000),sessions=franc(values.sessions,1,10000),amount=franc(values.amount,t?1:0);
 const shares=t?franc(values.shares||count,count,100000):undefined;
 if(resume&&!values.exercise?.trim())throw Error('EXERCISE');
 if(resume&&values.founded&&values.founded>new Date().toISOString().slice(0,10))throw Error('DATE');
 const different=values.cadence==='BIWEEKLY';
 const [plan]=validateLaunchRubrics([{key:'start_1',kind:t?'TONTINE':values.category||'CONTRIBUTION',name:values.rubric.trim(),
   participationMode:'RULE_BASED',contributionMode:'MONEY',nominalAmount:{amount,currency:'XAF'},amountBasis:t?'PER_SHARE':'PER_MEMBER',
   memberCount:count,shareCount:shares,potCount:t?Math.ceil(shares/sessions):undefined,sessions,
   duration:{unit:values.cadence==='WEEKLY'?'WEEKS':different?'SESSIONS':'MONTHS',value:sessions},
   managementFeePerPayment:0,fixedCostPerSession:0,estimatedExternalCostRate:0}]);
 return {name,kind:values.kind,origin:values.origin,governance:values.governance,plan,
   exercise:values.exercise?.trim()||'',founded:resume?values.founded||'':'',cadence:values.cadence,start:values.start||'',
   total:simulateRubricPlan(plan).totalNominalContributions};
}
export function planRoster(raw,existing){
 const names=new Map(),seen=new Set(),add=[],review=[],same=[];
 for(const m of existing){const k=nameKey(m.displayName);names.set(k,[...(names.get(k)||[]),m]);}
 const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>500)throw Error('LIMIT');
 for(const [i,line] of lines.entries()){
   const value=line.split(/[;\t]/)[0].trim(),k=nameKey(value);
   if(!i&&['nom','nom complet','displayname','name'].includes(k))continue;
   if(!k||value.length>120||/^[=+@-]|[<>\u0000-\u001f]/.test(value)){review.push(value||'…');continue}
   const found=names.get(k)??[];
   if(seen.has(k)||found.length>1||found.some(m=>m.status!=='active'||m.displayName.trim().toLowerCase()!==value.toLowerCase()))review.push(value);
   else if(found.length) same.push(value);
   else add.push(value);
   seen.add(k);
 }
 return {add,same,review};
}
const scoped=app=>JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]);
function tools(ctx,title){
 const {app,tx:t}=ctx,owner=scoped(app),d=el('dialog',undefined,'eco-flow'),top=el('header'),body=el('div',undefined,'flow-body'),feedback=el('p','','flow-feedback');
 d.id='ecoGroupFlow';d.setAttribute('aria-labelledby','ecoFlowTitle');const h=el('h2',title);h.id='ecoFlowTitle';
 feedback.setAttribute('role','status');let busy=false;
 const valid=()=>d.open&&owner===scoped(app);
 const leave=()=>{d.close();d.remove();window.removeEventListener('eco:context-changed',check);};
 const check=()=>{if(!valid())leave()};
 const btn=(txt,fn,primary=false)=>{const b=el('button',txt,primary?'primary':'secondary');b.type='button';b.onclick=async()=>{
  if(busy||!valid())return;busy=true;d.setAttribute('aria-busy','true');b.disabled=true;feedback.textContent='';
  try{await fn()}catch(e){if(valid())feedback.textContent=errorFor(e,t)}finally{busy=false;d.removeAttribute('aria-busy');b.disabled=false}
 };return b};
 const close=btn('×',leave);close.setAttribute('aria-label',t('Fermer','Close'));top.append(h,close);
 d.oncancel=e=>{if(busy)e.preventDefault()};d.onclose=leave;
 d.append(top,body,feedback);document.body.append(d);d.showModal();window.addEventListener('eco:context-changed',check);
 const removed=()=>{if(d.open)leave()};
 window.addEventListener('eco:navigation-leaving',removed);d.addEventListener('close',()=>window.removeEventListener('eco:navigation-leaving',removed),{once:true});
 const field=(host,text,name,type='text',initial='')=>{
  const l=el('label',text),n=el(Array.isArray(type)?'select':type==='area'?'textarea':'input');
  n.name=name;n.id='flow-'+name;
  if(Array.isArray(type)){for(const [id,label]of type)n.add(new Option(label,id));if(initial)n.value=initial}
  else {if(type==='area')n.rows=5;else n.type=type;if(type==='number'){n.min='0';n.step='1';n.inputMode='numeric'}if(type==='checkbox'){n.checked=Boolean(initial);l.className='flow-check'}else n.value=initial}
  l.append(n);host.append(l);return n
 };
 return {valid,leave,d,body,field,btn,feedback};
}
function errorFor(e,t){
 const messages={
 REFERENCE:['Indiquez la référence du solde vérifié.','Enter a reference for the balance.'],
 CASH_EXISTS:['Un mouvement existe déjà ou le journal est incomplet. Videz la case de caisse pour reprendre uniquement les noms.','The ledger is incomplete or contains entries. Clear opening cash to import names only.'],
 HANDOVER:['Choisissez les deux personnes, renseignez la décision et confirmez la vérification.','Select both people, enter the decision and confirm the review.'],
 NUMBER:['Vérifiez les montants entiers, les effectifs et les parts.','Check whole amounts, headcount and shares.'],
 NAME:['Indiquez le nom du groupe et de la rubrique.','Enter the group and category names.'],
 EXISTS:['Ce groupe figure déjà dans vos groupes. Sélectionnez-le pour reprendre son registre.','This group already exists. Select it to resume its register.'],
 EXERCISE:['Précisez l’exercice en cours.','Enter the current cycle.'],DATE:['La date historique ne peut pas être future.','The historical date cannot be in the future.'],
 LIMIT:['Limitez la reprise à 500 lignes par passage.','Import up to 500 lines at a time.'],
 CONFLICT:['Les données examinées ont changé. Rouvrez le dossier et vérifiez avant de poursuivre.','Data changed. Reopen and review it first.'],
 STALE_MEMBERSHIP_VERSION:['La fiche a changé. Actualisez les membres et préparez une nouvelle demande.','Membership changed. Refresh and prepare a new request.'],
 RUBRIC:['Choisissez la tontine concernée.','Choose a savings circle.'],
 MEMBER:['La liste des membres a changé. Reprenez la préparation.','The member list has changed. Review your plan.'],
 INVALID_COLLECTION_WINDOW:['Précisez une période valide, une référence et un minimum ou une cible. La date limite exige une cible.','Enter a valid period, reference and minimum or target. A deadline requires a target.'],
 STALE_RUBRIC_VERSION:['Cette rubrique a été révisée. Actualisez-la avant de réessayer.','This category was updated. Refresh before retrying.'],
 STALE_PLAN:['Cette proposition a changé. Actualisez les propositions avant de poursuivre.','This proposal has changed. Refresh proposals first.'],
 INVALID_PLAN:['Vérifiez les rubriques actives et les montants de la proposition.','Review the active categories and proposal amounts.'],
 MEETING_NOT_OPEN:['La séance a été fermée ou annulée.','The meeting is closed or cancelled.'],
 NETWORK_UNAVAILABLE:['Internet est nécessaire pour confirmer les habilitations.','Connect to confirm permissions.'],
 FORBIDDEN_SCOPE:['Cette opération est réservée aux personnes habilitées.','This operation requires authorization.'],
 PENDING:['Une création existe déjà. Reprenez-la ou choisissez un nouveau projet dans le studio.','Resume the existing creation or start a new project in the studio.'],
 UNSAVED:['Le studio contient une préparation. Enregistrez-la et poursuivez dans le studio.','The studio has pending changes. Save them and continue there.']
 };
 return t(...(messages[e.message]??['Opération interrompue. Vérifiez le groupe avant de recommencer.','Operation interrupted. Review the group before retrying.']));
}
async function quick(ctx,resume){
 const {tx:t,app}=ctx,ui=tools(ctx,resume?t('Reprendre un groupe','Resume a group'):t('Création rapide','Quick setup'));
 const {body,field,feedback,btn,leave,valid}=ui;
 if(resume){
   const alt=el('div',undefined,'flow-box');alt.append(el('strong',t('Déjà sur Eco ?','Already on Eco?')));
   const select=field(alt,t('Groupe existant','Existing group'),'existing',[['','—'],...ctx.groups().map(g=>[g.id,g.name])]);
   if(ctx.groups().length){alt.append(btn(t('Ouvrir le groupe sans le recréer','Open existing group'),async()=>{
     if(!select.value)return;const g=ctx.groups().find(g=>g.id===select.value);if(!g)throw Error('CONFLICT');
     leave();await ctx.select(g.id);
   }));body.append(alt)}
   body.append(el('p',t('Pour un registre papier, créez sa fiche ci-dessous puis rapprochez les membres et la caisse.','For a paper group, start below, then reconcile members and opening cash.')));
   body.append(btn(t('Importer un cahier, un message ou un document','Import a book, message or document'),()=>{leave();ctx.intake()}));
 }
 const box=el('div',undefined,'flow-grid');body.append(box);
 const name=field(box,t('Nom du groupe','Group name'),'name');name.maxLength=120;
 const kind=field(box,t('Famille','Type'),'kind',[['association','Association'],['rotating_tontine',t('Tontine Rotative','Rotating savings group')]]);
 const governance=field(box,t('Gestion','Governance'),'governance',[['community',t('Communautaire','Community')],['founder_managed',t('Fondateur','Founder')]],'community');
 const people=field(box,t('Membres prévus','Expected members'),'people','number');
 const sessions=field(box,t('Séances prévues','Meetings'),'sessions','number');
 field(box,t('Fréquence','Frequency'),'cadence',[['MONTHLY',t('Mensuelle','Monthly')],['BIWEEKLY',t('Deux fois par mois','Twice a month')],['WEEKLY',t('Hebdomadaire','Weekly')]]);
 field(box,t('Début du cycle (facultatif)','Cycle start (optional)'),'start','date');
 field(box,t(resume?'Exercice en cours':'Exercice (facultatif)',resume?'Current cycle':'Cycle (optional)'),'exercise');
 if(resume)field(box,t('Date de création connue','Original creation date'),'founded','date');
 const cat=field(box,t('Première rubrique','First category'),'category',[['CONTRIBUTION',t('Cotisation','Contribution')],['SAVINGS',t('Épargne','Savings')],['SOLIDARITY',t('Solidarité','Solidarity')]]);
 const rubric=field(box,t('Nom utilisé par le groupe','Group wording'),'rubric','text',cat.selectedOptions[0].text);
 const amount=field(box,t('Montant par séance et par personne ou part (F)','Amount per meeting per person or share (F)'),'amount','number');
 const shares=field(box,t('Parts totales, par défaut une par membre','Total shares, default one per person'),'shares','number');
 shares.parentElement.hidden=true;
 let original=rubric.value;
 const tune=()=>{const tr=kind.value==='rotating_tontine';shares.parentElement.hidden=!tr;cat.parentElement.hidden=tr;
   const next=tr?t('Tontine','Savings circle'):cat.selectedOptions[0].text;if(rubric.value===original||!rubric.value)rubric.value=next;original=next;};
 kind.addEventListener('change',tune);cat.addEventListener('change',tune);
 const preview=el('section',undefined,'flow-box'),info=el('p'),buttons=el('div',undefined,'flow-actions');preview.hidden=true;
 const ack=field(preview,t('Je confirme ces paramètres et la création du groupe.','I confirm these settings and the creation of the group.'),'confirm','checkbox');
 preview.prepend(info);let reviewed;
 const values=()=>Object.fromEntries([...box.querySelectorAll('input,select')].map(n=>[n.name,n.value]));
 const draft=()=>prepareGroup({...values(),origin:resume?'IMPORT_EXISTING':'NEW'},ctx.groups());
 const reset=()=>{reviewed=null;ack.checked=false;preview.hidden=true;feedback.textContent=''};
 box.oninput=reset;box.onchange=reset;
 const review=btn(t('Vérifier mes choix','Review settings'),()=>{
   reviewed=draft();const p=reviewed.plan;
   info.textContent=[reviewed.name,kind.selectedOptions[0].text,governance.selectedOptions[0].text,people.value+' '+t('membres prévus','expected members'),sessions.value+' '+t('séances','meetings'),p.name+' · '+fmt(p.nominalAmount.amount),t('Prévision de cycle ','Cycle forecast ')+fmt(reviewed.total),
    p.kind==='TONTINE'?p.shareCount+' '+t('parts, maximum de pots par séance ','shares, maximum pots per meeting ')+p.potCount+' · '+t('Brut par part ','Gross per share ')+fmt(p.sessions*p.nominalAmount.amount):'',
    t('Les membres seront ajoutés ou invités ensuite. Aucun encaissement.','Add or invite members next. No cash received.')].filter(Boolean).join(' · ');
   ack.checked=false;create.disabled=true;preview.hidden=false;preview.scrollIntoView({block:'nearest'});
 },true);
 const create=btn(t('Créer le groupe maintenant','Create group now'),async()=>{
   if(!reviewed||!ack.checked||JSON.stringify(draft())!==JSON.stringify(reviewed))throw Error('CONFLICT');
   if(!valid())return;
   feedback.textContent=t('Création en cours…','Creating…');
   await ctx.launch(reviewed);leave();
 },true);
 ack.onchange=()=>{create.disabled=!ack.checked};create.disabled=true;preview.append(create);
 buttons.append(review,btn(t('Personnaliser dans le studio','Customize in studio'),()=>{const data=draft();ctx.fill(data);leave();ctx.studio()}));
 body.append(buttons,preview);if(!resume)name.focus();
}
async function roster(ctx){
 const {tx:t,app}=ctx,g=ctx.group();
 if(!g||!ctx.manage())throw Error('FORBIDDEN_SCOPE');
 const {body,feedback,field,btn,valid,leave}=tools(ctx,t('Reprendre le registre','Resume the register')+' · '+g.name);
 body.append(el('p',t('Collez un nom complet par ligne, ou un fichier dont les noms sont en première colonne. Les homonymes nécessitent votre vérification.','Paste a full name per line, or upload a file with names in the first column. Review namesakes manually.')));
 const names=field(body,t('Membres à rapprocher','Members to reconcile'),'roster','area');
 const file=field(body,t('Fichier texte ou CSV séparé par des points-virgules','Text or semicolon-separated CSV file'),'file','file');
 file.accept='.csv,.tsv,.txt';const cash=field(body,t('Caisse initiale en F, uniquement avant la première écriture','Opening cash in F, before the first entry only'),'opening','number');
 const ref=field(body,t('Référence du registre ou du décompte','Book or count reference'),'reference');ref.maxLength=130;
 const preview=el('section',undefined,'flow-box'),summary=el('div'),review=btn(t('Comparer au groupe','Compare with group'),async()=>{
   reset();const data=await examine();if(!valid())return;
   draft=data;summary.replaceChildren();
   for(const [title,rows] of [[t('À ajouter','New'),data.add],[t('Déjà présents, ignorés','Already present, skipped'),data.same],[t('À préciser avant import','Review before import'),data.review]]){
    summary.append(el('strong',title+' · '+rows.length));if(rows.length)summary.append(el('p',rows.join(' · ')));
   }
   summary.append(el('p',data.opening?t('Ouverture de caisse à enregistrer ','Opening cash to post ')+fmt(data.opening):t('Aucun mouvement de caisse','No cash movement')));
   preview.hidden=false;enable();preview.scrollIntoView({block:'nearest'});
 },true);
 const examine=async()=>{
   const opening=franc(cash.value||0),reference=ref.value.trim();
   if(opening&&reference.length<3)throw Error('REFERENCE');
   const [existing,ledger]=await Promise.all([app.listMembers(),opening?app.ledger():null]);
   if(!valid())throw Error('CONFLICT');
   if(opening&&(!ledger||!Array.isArray(ledger.entries)||ledger.entries.length||ledger.summary?.cashBalance!==0))throw Error('CASH_EXISTS');
   return {...planRoster(names.value,existing),opening,reference,groupId:g.id};
 };
 let draft;
 preview.append(summary);
 const agree=field(preview,t('J’ai vérifié les identités et le solde initial.','I have verified the names and opening balance.'),'verified','checkbox');
 const commit=btn(t('Enregistrer les lignes vérifiées','Save reviewed rows'),async()=>{
   if(!allowed()||!valid()||JSON.stringify(await examine())!==JSON.stringify(draft)||!valid())throw Error('CONFLICT');
   const batch=draft;[names,file,cash,ref,agree,review].forEach(n=>n.disabled=true);
   try{
    let n=0;
    for(const label of batch.add){
      if(!valid()||!ctx.manage())throw Error('CONFLICT');
      feedback.textContent=t('Enregistrement ','Saving ')+(n+1)+' / '+batch.add.length;
      await app.addMember(label);n++;
    }
    if(!valid())return;
    if(batch.opening){
      const latest=await app.ledger();
      if(!valid()||latest.entries.length||latest.summary.cashBalance!==0)throw Error('CASH_EXISTS');
      await app.recordOpeningBalance(batch.opening,batch.reference,'opening_register_'+g.id);
    }
    if(!valid())return;
    body.replaceChildren(el('p',n+' '+t('membres ajoutés','members added')+' · '+fmt(batch.opening)+' '+t('à l’ouverture','opening balance'),'flow-box'),
      btn(t('Voir les membres','View members'),()=>{leave();ctx.go('members',{force:true})},true));
    feedback.textContent=navigator.onLine?t('Registre traité. Vérifiez les lignes dans le groupe.','Review the register in the group.'):t('Enregistré sur cet appareil, synchronisation en attente.','Saved on this device, sync pending.');
   }finally{
     if(valid()){reset(false);[names,file,cash,ref,agree,review].forEach(n=>n.disabled=false);void ctx.reloadMembers().catch(()=>{})}
   }
 },true);
 const allowed=()=>agree.checked&&draft&&!draft.review.length&&(draft.add.length||draft.opening);
 const enable=()=>{commit.disabled=!allowed()};
 const reset=(clear=true)=>{draft=null;agree.checked=false;preview.hidden=true;enable();if(clear)feedback.textContent=''};
 [names,cash,ref].forEach(n=>n.oninput=()=>reset());agree.onchange=enable;
 file.onchange=async()=>{reset();const f=file.files[0];if(!f)return;if(f.size>180000){feedback.textContent=t('Fichier trop volumineux. Limite 180 ko.','File too large. Limit 180 kB.');return}
 try{const text=await f.text();if(valid()&&file.files[0]===f&&!file.disabled){names.value=text;reset()}}catch{feedback.textContent=t('Lecture impossible.','Cannot read file.')}};
 preview.append(commit);body.append(review,preview,btn(t('Reprendre plutôt les séances, cahiers et bénéficiaires','Import meetings, books and beneficiaries instead'),()=>{leave();ctx.intake()}));reset();
}
async function handover(ctx){
 const {tx:t,app}=ctx,g=ctx.group();if(!g)return;
 const {body,field,btn,feedback,valid,leave}=tools(ctx,t('Passation de gestion','Manager handover')+' · '+g.name);
 const actor=app.currentActor(),owner=g.createdBy===actor;
 const load=async()=>{
   body.replaceChildren();feedback.textContent=t('Vérification des habilitations…','Checking permissions…');
   try{
    const state=await app.managementHandover();if(!valid())return;
    const members=owner||state?await app.listMembers():[];
    if(!valid())return;
    const title=m=>'N° '+(m.memberNumber||'—')+' · '+m.displayName,find=id=>{const m=members.find(m=>m.id===id);return m?title(m):'—'};
    feedback.textContent='';
    const send=async(input)=>{
       if(!valid())return;
       const r=await app.managementHandover({...input,proposal:state?.data.proposal});if(!valid())return;
       if(!r)throw Error('CONFLICT');
       if(r.data.state==='ACCEPTED'){
         await ctx.refreshPermissions();if(!valid())return;
       }
       await load();
    };
    if(state){
       const data=state.data,c=el('article',undefined,'flow-box');
       const labels={PROPOSED:t('En attente de réponse','Pending response'),ACCEPTED:t('Gestion transmise','Management transferred'),DECLINED:t('Proposition refusée','Declined'),CANCELLED:t('Proposition annulée','Cancelled')};
       c.append(el('strong',labels[data.state]),el('p',find(data.from)+' → '+find(data.to)),el('p',data.decision),el('small',new Date(state.updatedAt).toLocaleString()));
       if(data.founderRetained)c.append(el('p',t('Le fondateur conserve ses prérogatives.','The founder retains their authority.')));
       body.append(c);
       if(state.status==='DRAFT'){
         if(owner)c.append(btn(t('Annuler cette proposition','Cancel proposal'),()=>send({action:'CANCEL'})));
         if(data.recipient===actor){
           const ack=field(c,t('J’ai vérifié le mandat et j’accepte la responsabilité de gestion.','I reviewed the mandate and agree to take responsibility.'),'agree','checkbox');
           const accept=btn(t('Accepter la gestion','Accept management'),()=>{if(ack.checked)return send({action:'ACCEPT'})},true);
           accept.disabled=true;ack.onchange=()=>{accept.disabled=!ack.checked};
           c.append(accept,btn(t('Refuser','Decline'),()=>send({action:'DECLINE'})));
         }
         return;
       }
    }
    if(!owner){if(!state)body.append(el('p',t('Aucune passation à votre attention.','No handover addressed to you.')));return}
    const active=members.filter(m=>m.status==='active'),list=rows=>[['','—'],...rows.map(m=>[m.id,title(m)])];
    const from=field(body,t('Gestion sortante','Outgoing manager'),'from',list(active.filter(m=>m.userId===actor||m.roles.includes('manager'))));
    const to=field(body,t('Successeur, membre actif avec compte Eco','Successor, active member with an Eco account'),'to',list(active.filter(m=>m.userId!==actor&&!hasManagerRole(m.roles))));
    const decision=field(body,t('Référence du procès-verbal ou de la décision','Minutes or decision reference'),'decision');decision.maxLength=180;
    const note=el('p',t('Le successeur doit se connecter et accepter dans Membres. Les fonctions du bureau et du fondateur sont conservées. Les autres mandats délégués restent distincts.','The successor must sign in and accept under Members. Other officer, founder and delegated roles are retained.'),'flow-box');
    body.append(note);
    const ack=field(body,t('Le bureau a vérifié les comptes, la caisse, les pièces et les opérations en attente.','The committee has checked accounts, cash, records and pending entries.'),'verified','checkbox');
    body.append(btn(t('Soumettre la passation','Propose handover'),async()=>{
      const a=active.find(m=>m.id===from.value),b=active.find(m=>m.id===to.value);
      if(!a||!b||!ack.checked||decision.value.trim().length<3)throw Error('HANDOVER');
      await send({action:'PROPOSE',from:a.id,to:b.id,fromRevision:a.lifecycleRevision??0,toRevision:b.lifecycleRevision??0,decision:decision.value.trim()});
    },true));
   }catch(e){if(valid()){feedback.textContent=errorFor(e,t);body.append(btn(t('Actualiser le mandat','Refresh mandate'),load))}}
 };
 await load();
}
export async function openCollectionWindow(ctx,r){
 const owner=scoped(ctx.app),mod=await import('./collection-window.js');
 if(owner===scoped(ctx.app)&&!document.querySelector('#ecoGroupFlow'))mod.openWindow(ctx,r,{tools,fmt,el,franc});
}
export function openGroupPath(ctx,action){
 if(document.querySelector('#ecoGroupFlow'))return;
 if(action==='scenario'||action==='resume-plan'){
   const scope=scoped(ctx.app);
   return import('./group-scenario.js').then(m=>{if(scope===scoped(ctx.app)&&!document.querySelector('#ecoGroupFlow'))return m.openScenario(ctx,{tools,fmt,el,franc,resume:action==='resume-plan'})});
 }
 return action==='handover'?handover(ctx):action==='roster'?roster(ctx):quick(ctx,action==='resume');
}
