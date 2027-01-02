// The dropdown always contains the complete authorised roster. Search never
// changes the selected member before the financial review has been accepted.
const normalizeName=value=>String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function locateMembers(people,query){
 const key=normalizeName(query).replace(/^n[°º]?\s*(?=\d)/,'');
 if(!key)return [];
 return people.filter((m,i)=>/^\d+$/.test(key)?Number(m.memberNumber??i+1)===Number(key):
   key.split(/\s+/).every(word=>normalizeName(m.displayName).includes(word)));
}
export function individualNav({people,select,manager,tx,move,scope}){
 const panel=document.getElementById('individualNav'),find=document.getElementById('individualFind');
 const previous=document.getElementById('individualPrevious'),matches=document.getElementById('individualMatches');
 const position=document.getElementById('individualPosition');
 const i=select.selectedIndex,last=people[i-1];
 panel.hidden=!manager||people.length<2;
 if(panel.dataset.scope!==scope||panel.dataset.member!==select.value||panel.hidden){
   find.value='';matches.replaceChildren();panel.dataset.scope=scope;panel.dataset.member=select.value;
 }
 const caption=m=>'N° '+(m.memberNumber??people.indexOf(m)+1)+' · '+m.displayName;
 position.textContent=(i+1)+' / '+people.length;
 previous.disabled=!last;previous.textContent=tx('Précédent','Previous');
 previous.title=last?caption(last):'';
 previous.onclick=()=>last&&move(last.id);
 find.placeholder=tx('Nom ou numéro du membre','Name or member number');
 find.setAttribute('aria-label',find.placeholder);
 find.oninput=()=>{
   matches.replaceChildren();
   if(!find.value.trim())return;
   const list=locateMembers(people,find.value);
   if(!list.length)matches.textContent=tx('Aucun membre trouvé','No matching member');
   for(const m of list.slice(0,6)){
     const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=caption(m);
     b.dataset.matchMember=m.id;b.onclick=()=>move(m.id);matches.append(b);
   }
   if(list.length>6)matches.append(tx('Précisez le nom ou choisissez dans la liste complète.','Refine the name or use the full list.'));
 };
 find.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();find.value='';find.oninput()}
   if(e.key==='Enter'){
     e.preventDefault();const buttons=matches.querySelectorAll('button');
     if(buttons.length===1)buttons[0].click();else buttons[0]?.focus();
   }
 };
 if(find.value)find.oninput();
}

// A confirmed sheet is processed through the same per-cell editor as manual
// validation. A refused, stale or failed row stops the sequence. Never replay
// earlier rows, never treat an offline write as a server acknowledgement.
export async function reviewIndividualDrafts({rows,member,tx,fmt,review,valid,save,notify}){
 if(!rows.length)return false;
 if(rows.some(r=>!Number.isSafeInteger(r.target)||r.target<0)){
   notify(tx('Vérifiez les montants entiers et positifs ou nuls.','Check amounts are whole numbers of zero or more.'));return false;
 }
 const summary=rows.map(r=>r.meeting+' · '+r.rubric+' · '+fmt(r.current)+' → '+fmt(r.target)).join('\n');
 const note=tx('Les montants de droite remplacent les anciens. Chaque ligne est enregistrée séparément. Si vous interrompez la validation, les lignes déjà enregistrées sont conservées.',
   'Amounts on the right replace previous amounts. Entries save individually. If you stop, entries already saved are kept.');
 if(!await review({title:tx('Valider la fiche de ','Review entries for ')+member,context:summary+'\n\n'+note,tx}))return false;
 let saved=0;
 for(const row of rows){
   if(!valid(row)||!await save(row)){
     notify(tx('Vérifiez les lignes restantes. Lignes traitées sur cet appareil','Review remaining entries. Entries processed on this device')+' · '+saved+' / '+rows.length);
     return false;
   }
   saved++;
 }
 return true;
}

// A visible receipt is not proof that every obligation has been fulfilled.
// The register never creates arrears, records attendance or issues a reminder to a member.
export function passageStatus(rubrics,read){
 let status='EMPTY';
 for(const rubric of rubrics){
   const {pending,draft,amount,review}=read(rubric.id);
   if(review)return 'REVIEW';
   if(pending)status='PENDING';
   else if(draft&&status!=='PENDING')status='DRAFT';
   else if(amount>0&&status==='EMPTY')status='RECEIVED';
 }
 return status;
}
const passageViews=new WeakMap();
export function refreshPassage(meetingId,memberId){
 for(const panel of document.querySelectorAll('.eco-passages')){
   const data=passageViews.get(panel);
   if(data?.meetingId===meetingId)data.refresh(memberId);
 }
}
export function meetingPassages({meetingId,scope,people,status,openSheet,allowed,tx}){
 const el=(tag,label)=>{const e=document.createElement(tag);if(label!=null)e.textContent=label;return e};
 const box=el('details'),caption=el('summary'),title=el('span'),rows=el('div'),explain=el('p'),actions=el('div');
 box.className='eco-passages';caption.append(title);title.setAttribute('aria-live','polite');
 const key='eco.passage.1.'+scope;
 let muted=false;
 try{muted=sessionStorage.getItem(key)==='off'}catch{}
 const roster=people.filter(m=>m.status==='active'),state=new Map(roster.map(m=>[m.id,status(m.id)]));
 const label={EMPTY:tx('Sans versement visible','No payment shown'),DRAFT:tx('Saisie à valider','Entry to confirm'),
   PENDING:tx('Envoi en attente','Pending upload'),REVIEW:tx('À comparer','Compare amounts')};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.className='secondary';b.onclick=fn;return b};
 const mute=button('',()=>{
   if(!allowed())return;
   muted=!muted;
   try{if(muted)sessionStorage.setItem(key,'off');else sessionStorage.removeItem(key)}catch{}
   if(muted){box.open=false;caption.focus()}
   draw();
 });
 const search=el('input');search.type='search';search.placeholder=tx('Nom ou numéro du membre','Member name or number');
 search.setAttribute('aria-label',search.placeholder);actions.append(search,mute);
 rows.className='eco-passage-rows';actions.className='eco-passage-actions';
 box.append(caption,explain,actions,rows);
 const draw=()=>{
   if(!allowed()){box.remove();return}
   const missing=roster.filter(m=>state.get(m.id)==='EMPTY');
   const check=roster.filter(m=>!['EMPTY','RECEIVED'].includes(state.get(m.id)));
   const text=muted?tx('Rappel masqué · Voir les passages','Reminder muted · View progress'):
     tx('Sans versement visible','No payment shown')+' · '+missing.length+' / '+roster.length+
     (check.length?'   ·   '+check.length+tx(' à vérifier',' to check'):'');
   if(title.textContent!==text)title.textContent=text;
   if(!box.open)return;
   explain.textContent=(navigator.onLine===false?tx('Hors connexion. ','Offline. '):'')+
     tx('Un versement positif sur une rubrique de la feuille suffit pour quitter la liste. Les prêts décaissés et les sorties ne comptent pas. Une absence de versement ne crée aucune dette. Vérifiez les saisies en attente avant de ressaisir.',
     'A positive payment in any sheet category removes the member from the list. Loans issued and outflows do not count. No debt is created. Check pending entries before entering a payment again.');
   mute.textContent=muted?tx('Réactiver le rappel','Resume reminder'):tx('Masquer pour cette séance','Mute for this meeting');
   const all=missing.concat(check),matches=search.value.trim()?locateMembers(all,search.value):all;
   const focused=rows.contains(document.activeElement)?document.activeElement.dataset.passageMember:null;
   rows.replaceChildren();
   if(!matches.length)rows.append(el('p',all.length?tx('Aucun membre trouvé.','No matching member.'):tx('Un versement apparaît pour chaque membre actif.','Each active member has a recorded payment.')));
   for(const person of matches){
     const b=button((person.memberNumber?'N° '+person.memberNumber+' · ':'')+person.displayName,()=>{
       if(!allowed()||!box.isConnected)return;
       if(status(person.id)!==state.get(person.id)){refresh(person.id);return}
       openSheet(person.id);
     });
     b.dataset.passageMember=person.id;b.append(el('small',label[state.get(person.id)]));rows.append(b);
     if(focused===person.id)b.focus({preventScroll:true});
   }
 };
 const queue=new Set();
 let queued=false;
 function refresh(id){
   if(!state.has(id))return;
   queue.add(id);
   if(queued)return;
   queued=true;
   requestAnimationFrame(()=>{
     queued=false;
     if(!box.isConnected||!allowed()){box.remove();return}
     let changed=false;
     for(const id of queue){const next=status(id);if(next!==state.get(id)){changed=true;state.set(id,next)}}
     queue.clear();
     if(changed)draw();
   });
 }
 passageViews.set(box,{meetingId,refresh});
 search.oninput=draw;
 box.ontoggle=()=>{if(box.open){for(const m of roster)state.set(m.id,status(m.id));draw()}else rows.replaceChildren()};
 draw();
 return box;
}
