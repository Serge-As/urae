const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e;};
const context=app=>JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]);
const option=(value,text)=>{const e=node('option',text);e.value=value;return e;};
const field=(form,id,label,type='text',required=false)=>{const l=node('label',label),e=node(type==='select'?'select':'input');e.id=id;if(type!=='select')e.type=type;e.required=required;l.append(e);form.append(l);return e;};
// A refresh of the same board must not dismount a live editor. No form
// values leave this DOM node until a deliberate submission.
const quoteEditors=new WeakMap();
export function clearMarketQuoteBoard(root){
 if(!root)return;
 quoteEditors.delete(root);root.replaceChildren();root.hidden=true;
}
export function renderMarketQuoteBoard({root,app,stocks,quotes,orders,isManager,tx,fmt,refresh,notify,showError}){
 if(!root)return;
 if(!isManager()||!app.activeGroup()){clearMarketQuoteBoard(root);return;}
 root.hidden=false;
 const captured=context(app),current=()=>captured===context(app)&&isManager();
 const listed=stocks.filter(x=>x.data.published&&x.data.ownership!=='POT_RESERVED');
 const articles=()=>listed.map(s=>option(s.id,s.title+(s.data.variant?' · '+s.data.variant:'')));
 const label=tx('Établir le devis','Create quote'),prev=quoteEditors.get(root);
 if(prev&&prev.scope===captured&&prev.form.parentNode===root&&(prev.label===label||prev.dirty||prev.busy)){
   // Keep the focused element, keyboard and submission lock. Never silently
   // switch a draft to another item when its stock has just disappeared.
   while(prev.form.nextSibling)prev.form.nextSibling.remove();
   const chosen=prev.stock.value,signature=JSON.stringify(listed.map(s=>[s.id,s.title,s.data.variant,s.data.unitPrice]));
   if(signature!==prev.signature){
     prev.stock.replaceChildren(...articles());
     const found=listed.find(s=>s.id===chosen),prior=prev.prices.get(chosen);
     if(found&&(!prev.dirty||found.data.unitPrice===prior))prev.stock.value=chosen;
     else if(prev.dirty){
       prev.stock.prepend(option('',tx('Article modifié · choisissez à nouveau','Item changed · select again')));
       prev.stock.value='';
     }
     prev.signature=signature;prev.prices=new Map(listed.map(s=>[s.id,s.data.unitPrice]));
   }
 }else{
 root.replaceChildren();
 root.append(node('h3',tx('Devis, coûts rendus et acceptation','Quotes, landed costs and acceptance')),node('p',tx('Un devis ne réserve rien. Les frais laissés vides restent inconnus ; leur confirmation est nécessaire avant acceptation.','A quote reserves nothing. Blank costs remain unknown and must be confirmed before acceptance.'),'hint'));
 const form=node('form',undefined,'form-grid market-quote-form');
 const stock=field(form,'quoteStockItem',tx('Article et variante','Item and variant'),'select',true);stock.append(...articles());
 const quantity=field(form,'quoteQuantity',tx('Quantité','Quantity'),'number',true);quantity.min='1';quantity.step='1';quantity.value='1';
 const customer=field(form,'quoteCustomer',tx('Référence client','Customer reference'),'text',true);customer.maxLength=240;
 const price=field(form,'quoteUnitPrice',tx('Prix unitaire XAF ; vide = prix de vitrine','Unit price XAF; blank = listed price'),'number');price.min='0';price.step='1';
 const freight=field(form,'quoteFreight',tx('Frais de remise XAF ; vide = inconnus','Handover costs XAF; blank = unknown'),'number');freight.min='0';freight.step='1';
 const other=field(form,'quoteOtherCosts',tx('Autres frais XAF ; vide = inconnus','Other costs XAF; blank = unknown'),'number');other.min='0';other.step='1';
 const expires=field(form,'quoteValidUntil',tx('Offre valable jusqu’au','Offer valid until'),'datetime-local',true);
 const terms=field(form,'quoteDeliveryTerms',tx('Remise, délai et conditions convenus','Agreed handover, timing and terms'),'text',true);terms.maxLength=500;
 const save=node('button',tx('Établir le devis','Create quote'),'secondary');save.type='submit';form.append(save);root.append(form);
 const state={scope:captured,form,stock,label,dirty:false,busy:false,signature:JSON.stringify(listed.map(s=>[s.id,s.title,s.data.variant,s.data.unitPrice])),prices:new Map(listed.map(s=>[s.id,s.data.unitPrice]))};
 quoteEditors.set(root,state);
 form.oninput=form.onchange=()=>{state.dirty=true;};
 form.onsubmit=e=>{e.preventDefault();if(state.busy||!current()||quoteEditors.get(root)!==state)return;state.busy=true;save.disabled=true;const entered=[...form.querySelectorAll('input,select')];for(const field of entered)field.disabled=true;void(async()=>{try{await app.createMarketQuote({stockItemId:stock.value,quantity:Number(quantity.value),customerRef:customer.value.trim(),unitPrice:price.value===''?undefined:Number(price.value),freight:freight.value===''?null:Number(freight.value),otherCosts:other.value===''?null:Number(other.value),validUntil:new Date(expires.value).toISOString(),deliveryTerms:terms.value.trim()});if(current()&&quoteEditors.get(root)===state){state.dirty=false;form.reset();notify(tx('Devis enregistré ; aucun stock réservé.','Quote saved; no stock reserved.'));await refresh();}}catch(error){if(current())showError(error);}finally{state.busy=false;save.disabled=false;for(const field of entered)field.disabled=false;}})();};
 }
 if(!quotes.length){root.append(node('p',tx('Aucun devis pour ce groupe.','No quote for this group.'),'hint'));return;}
 const choices=node('div',undefined,'market-quote-choices'),selected=new Set(),compare=node('button',tx('Comparer 2 à 4 devis','Compare 2 to 4 quotes'),'secondary'),result=node('div');compare.type='button';result.id='marketQuoteComparison';result.setAttribute('aria-live','polite');
 for(const q of quotes){const l=node('label'),check=node('input');check.type='checkbox';check.value=q.id;check.dataset.quoteCompare=q.id;check.onchange=()=>{if(check.checked)selected.add(q.id);else selected.delete(q.id);};l.append(check,document.createTextNode(q.title+' · '+q.data.quantity+' · '+q.data.customerRef));choices.append(l);}
 compare.onclick=()=>{if(!current())return;if(selected.size<2||selected.size>4){result.textContent=tx('Sélectionnez de deux à quatre devis.','Select two to four quotes.');return;}compare.disabled=true;void app.compareMarketQuotes([...selected]).then(data=>{if(!current())return;result.replaceChildren(node('p',data.comparable?tx('Quantité, unité, client et devise comparables. Vérifiez aussi les variantes et les conditions.','Comparable quantity, unit, customer and currency. Also check variants and terms.'):tx('Les quantités, unités, clients ou devises diffèrent : comparaison directe du total non pertinente.','Quantities, units, customers or currencies differ: direct total comparison is not meaningful.'),'hint'));const wrap=node('div',undefined,'market-quote-table-wrap'),table=node('table'),head=node('thead'),tr=node('tr');for(const title of [tx('Devis / article','Quote / item'),tx('Quantité et variante','Quantity and variant'),tx('Marchandises','Goods'),tx('Remise','Handover'),tx('Autres frais','Other costs'),tx('Total','Total'),tx('Conditions / validité','Terms / validity')])tr.append(node('th',title));head.append(tr);table.append(head);const body=node('tbody');for(const q of data.quotes){const d=q.data,row=node('tr'),cost=v=>v==null?tx('À confirmer','To confirm'):fmt(Number(v));for(const text of [q.title,d.quantity+' '+d.unit+' · '+(d.variant||'—'),cost(d.goodsTotal),cost(d.freight),cost(d.otherCosts),cost(d.total),d.deliveryTerms+' · '+d.validUntil])row.append(node('td',text));body.append(row);}table.append(body);wrap.append(table);result.append(wrap);}).catch(error=>{if(current())showError(error);}).finally(()=>{compare.disabled=false;});};
 root.append(choices,compare,result);
 for(const q of quotes){const accepted=orders.find(o=>o.data.sourceQuoteId===q.id),a=node('article',undefined,'item market-quote-card');a.dataset.marketQuoteId=q.id;const d=q.data;
  a.append(node('strong',q.title+' · '+d.customerRef),node('p',d.quantity+' '+d.unit+' · '+tx('Prix unitaire : ','Unit price: ')+fmt(Number(d.unitPrice))),node('p',tx('Coût rendu : ','Landed cost: ')+(d.total==null?tx('À confirmer — frais incomplets','To confirm — incomplete costs'):fmt(Number(d.total)))),node('small',d.deliveryTerms+' · '+d.validUntil));
  const accept=node('button',accepted?tx('Commande déjà créée','Order already created'):tx('Accepter et réserver ce devis','Accept and reserve this quote'),'primary');accept.type='button';accept.dataset.quoteAccept=q.id;accept.disabled=Boolean(accepted)||d.total==null||Date.parse(d.validUntil)<=Date.now();
  accept.onclick=()=>{if(!current())return;accept.disabled=true;void app.acceptMarketQuote(q.id).then(async()=>{if(current()){notify(tx('Devis accepté ; une commande et sa réservation créées.','Quote accepted; one order and reservation created.'));await refresh();}}).catch(error=>{if(current())showError(error);}).finally(()=>{accept.disabled=Boolean(accepted)||d.total==null||Date.parse(d.validUntil)<=Date.now();});};a.append(accept);root.append(a);
 }
}

export function appendGroupBuyCard({root,app,campaign,getMembers,isManager,tx,fmt,refresh,notify,showError}){
 const captured=context(app),current=()=>captured===context(app),d=campaign.data,a=node('article',undefined,'item market-group-buy');a.dataset.groupBuyId=campaign.id;
 a.append(node('strong',campaign.title),node('p',tx('Engagé : ','Committed: ')+d.committedQuantity+' / '+d.thresholdQuantity+' · '+(d.state==='THRESHOLD_MET'?tx('Seuil atteint','Threshold met'):tx('Seuil à atteindre','Threshold pending'))),node('small',tx('Engagement sans débit de caisse ni réservation automatique. Les frais sont une répartition prévisionnelle.','Commitment without a cashbox debit or automatic stock reservation. Cost allocation is provisional.')));
 if(['OPEN','THRESHOLD_MET'].includes(d.state)&&Date.parse(d.deadline)>Date.now()){
  const form=node('form',undefined,'form-grid'),member=field(form,'campaignMember-'+campaign.id,tx('Participant','Participant'),'select',true),me=getMembers().find(m=>m.userId===app.currentActor()),members=isManager()?getMembers():me?[me]:[];
  for(const m of members.filter(m=>m.status==='active'))member.append(option(m.id,m.displayName||m.name||m.id));if(me)member.value=me.id;
  const action=field(form,'campaignAction-'+campaign.id,tx('Action','Action'),'select',true);action.append(option('COMMIT',tx('Ajouter à mon engagement','Add to commitment')),option('WITHDRAW',tx('Retirer une quantité de mon engagement','Withdraw committed quantity')));
  const quantity=field(form,'campaignQuantity-'+campaign.id,tx('Quantité','Quantity'),'number',true);quantity.min='1';quantity.step='1';quantity.value='1';
  const submit=node('button',tx('Confirmer cet engagement','Confirm commitment'),'secondary');submit.type='submit';form.append(submit);let attempt,pending=false;
  form.onsubmit=e=>{e.preventDefault();if(pending||!current())return;const input={membershipId:member.value,quantity:Number(quantity.value),withdraw:action.value==='WITHDRAW'},fingerprint=JSON.stringify(input);if(!attempt||attempt.fingerprint!==fingerprint)attempt={fingerprint,key:crypto.randomUUID()};pending=true;for(const el of form.elements)el.disabled=true;void app.commitGroupBuy(campaign.id,input.membershipId,input.quantity,{idempotencyKey:attempt.key,withdraw:input.withdraw}).then(async()=>{if(current()){if(!input.withdraw&&!attempt.observed){attempt.observed=true;void app.recordEcoPulse({itemId:campaign.id,itemKind:'group-buy',action:'PURCHASE_INTENT',source:'group-shop',groupId:app.activeGroup(),tags:['group-buy','marketplace']}).catch(()=>{});}notify(tx('Engagement mis à jour ; caisse inchangée.','Commitment updated; cashbox unchanged.'));await refresh();}}).catch(error=>{if(current())showError(error);}).finally(()=>{pending=false;for(const el of form.elements)el.disabled=false;});};a.append(form);
 }
 const details=node('details'),summary=node('summary',tx('Voir participants et répartition des frais','View participants and cost allocation')),data=node('div');details.append(summary,data);let loading=false;
 details.ontoggle=()=>{if(!details.open||loading||!current())return;loading=true;void app.groupBuySummary(campaign.id).then(s=>{if(!current())return;data.replaceChildren(node('p',tx('Frais communs : ','Shared costs: ')+(s.sharedCosts===null?tx('À confirmer','To confirm'):fmt(s.sharedCosts))));for(const x of s.allocations){const m=getMembers().find(m=>m.id===x.membershipId);data.append(node('p',(m?.displayName||m?.name||x.membershipId)+' · '+x.quantity+' · '+(x.sharedCost===null?tx('Frais inconnus','Unknown costs'):fmt(x.sharedCost))));}}).catch(error=>{if(current())showError(error);}).finally(()=>{loading=false;});};a.append(details);root.append(a);
}
