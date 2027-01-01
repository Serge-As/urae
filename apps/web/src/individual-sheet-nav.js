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
