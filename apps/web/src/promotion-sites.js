import {regionalCapitals,localityKey,priceSites} from '../../../packages/market/src/site-promotion.js';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const action=(text,run,primary=false)=>{
 const b=el('button',text,primary?'primary':'secondary');b.type='button';
 b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await run()}finally{b.disabled=false}};return b;
};
const field=(host,caption,key,type='text',defaultValue='')=>{
 const l=el('label',caption),i=el('input');i.type=type;i.name=key;i.value=defaultValue;
 if(type==='number'){i.min='0';i.step='1';i.inputMode='numeric'}
 l.append(i);host.append(l);return i;
};
function facts(entries){
 const d=el('dl',undefined,'promo-facts');for(const [k,v]of entries){
  const cell=el('div');cell.append(el('dt',k),el('dd',v));d.append(cell);
 }return d;
}
const download=(name,s)=>{
 const url=URL.createObjectURL(new Blob([s],{type:'text/plain;charset=utf-8'}));
 const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function explain(e,t){
 const msg={
  PROMOTION_AMOUNT:['Vérifiez les quantités et les montants entiers.','Check whole amounts and quantities.'],
  PROMOTION_FIELDS:['Précisez le code, le produit et l’unité. Le code accepte les lettres sans accent, chiffres, tiret et soulignement.','Enter a code, product and unit. Use unaccented letters, digits, hyphens and underscores in codes.'],
  PROMOTION_SITES:['Précisez la ville, le lieu et la quantité de chaque site. 1 à 30 sites par envoi.','Set a city, point and quantity for each site. Send 1 to 30 sites at a time.'],
  PROMOTION_DUPLICATE_SITE:['Un site figure déjà dans cette campagne. Vérifiez le bilan avant de continuer.','A site is already included. Check the report first.'],
  PROMOTION_TERMS:['Ce code identifie une autre offre. Gardez les mêmes conditions pour une extension ou changez de code.','Use the same terms to extend an offer or choose a different code.'],
  PROMOTION_COVERAGE:['La couverture nationale requiert les dix chefs-lieux régionaux.','National coverage requires all ten regional capitals.'],
  PROMOTION_BUDGET:['La remise totale dépasse le budget de ce lot. Réduisez les quantités ou adaptez le budget.','The total discount exceeds this allocation. Reduce quantities or adjust the budget.'],
  PROMOTION_MARGIN:['Le net vendeur ne couvre pas le coût et la marge minimale.','Seller proceeds do not cover cost and minimum margin.'],
  PROMOTION_PERIOD:['Vérifiez les dates. La fin doit être future et postérieure au début.','Check dates. The end must be in the future and after the start.'],
  INVALID_ECO_OFFER:['Vérifiez le prix et la remise entière de 6 à 99 %.','Check the price and a whole discount between 6 and 99%.'],
  INSUFFICIENT_STOCK:['Quantité indisponible. Actualisez les sites.','Not enough stock. Refresh sites.']
 };
 return t(...(msg[e?.message]??[navigator.onLine?'Confirmation indisponible. Actualisez avant de réessayer.':'Hors connexion. La publication, la réservation et les bilans actualisés attendent le réseau.',navigator.onLine?'No confirmation. Refresh before retrying.':'Offline. Publishing, reservations and current reports require a connection.']));
}
function prepare(host,{t,fmt,app,valid,reload}){
 const editor=el('details');editor.id='ecoPromoEditor';editor.append(el('summary',t('Préparer une vente ou ajouter des sites','Prepare a sale or add sites')));
 const form=el('form'),grid=el('div',undefined,'promo-grid'),sites=el('div',undefined,'promo-sites'),review=el('div',undefined,'promo-preview'),status=el('output');
 status.setAttribute('role','status');
 const code=field(grid,t('Code de campagne','Campaign code'),'campaign');
 const label=field(grid,t('Produit','Product'),'product'),unit=field(grid,t('Unité vendue','Sales unit'),'unit','text',t('pièce','unit'));
 const price=field(grid,t('Prix de référence en F','Reference price in XAF'),'price','number');
 const discount=field(grid,t('Remise vendeur en %','Seller discount in %'),'discount','number');
 const cost=field(grid,t('Coût par unité en F','Cost per unit in XAF'),'cost','number');
 const margin=field(grid,t('Marge minimale en F par unité','Minimum margin per unit in XAF'),'margin','number','0');
 const budget=field(grid,t('Remise totale maximale de ce lot en F','Maximum total discount for this allocation in XAF'),'budget','number');
 for(const i of [code,label,unit,price,discount,cost,margin,budget])i.required=true;
 code.maxLength=32;price.min='1';discount.min='6';discount.max='99';
 const start=field(grid,t('Début facultatif, heure de Douala','Optional start, Douala time'),'start','datetime-local');
 const end=field(grid,t('Fin facultative, heure de Douala','Optional end, Douala time'),'end','datetime-local');
 const actions=el('div',undefined,'actions'),check=el('button',t('Vérifier les montants','Check amounts'),'primary');check.type='submit';
 const invalid=()=>{review.replaceChildren();status.textContent=''};
 function add(city='',point='',quantity=''){
   if(sites.children.length>=30)return;
   const line=el('div',undefined,'promo-site');sites.append(line);
   for(const input of [field(line,t('Ville','City'),'city','text',city),field(line,t('Point de retrait','Collection point'),'point','text',point),field(line,t('Quantité','Quantity'),'qty','number',quantity)]){
     input.required=true;if(input.name==='qty')input.min='1';
   }
   const remove=action('×',()=>{line.remove();invalid()});remove.setAttribute('aria-label',t('Retirer ce site','Remove site'));line.append(remove);invalid();
 }
 add();
 const national=field(form,t('Inclure les dix chefs-lieux régionaux','Include the ten regional capitals'),'national','checkbox');
 national.onchange=()=>{
   if(national.checked){
     const existing=new Set([...sites.querySelectorAll('[name=city]')].map(i=>localityKey(i.value)));
     const blank=sites.querySelector('.promo-site:only-child');
     if(blank&&[...blank.querySelectorAll('input')].every(i=>!i.value))blank.remove();
     for(const city of regionalCapitals)if(!existing.has(localityKey(city)))add(city);
   }invalid();
 };
 form.prepend(el('p',t('La vente se déroule dans Eco. Chaque site a son stock. Sans fin indiquée, l’offre reste valable jusqu’à sa suspension ou l’épuisement du lot. Pour une extension, reprenez le code et les conditions en indiquant uniquement les nouveaux sites et leur budget.','The sale runs in Eco. Each point has its own stock. With no end date, it runs until paused or depleted. Use the same code and terms to add only new sites and their budget.')),grid);
 actions.append(action(t('+ Ajouter un site','+ Add a site'),()=>add()),check);
 form.append(sites,actions,status,review);editor.append(form);host.append(editor);
 const stamp=v=>v?v+':00+01:00':'';
 const read=()=>({code:code.value.trim(),label:label.value.trim(),unit:unit.value.trim(),reference:price.valueAsNumber,discount:discount.valueAsNumber,
   unitCost:cost.valueAsNumber,minimumMargin:margin.valueAsNumber,budget:budget.valueAsNumber,from:stamp(start.value),until:stamp(end.value),national:national.checked,
   sites:[...sites.children].map(row=>({city:row.querySelector('[name=city]').value.trim(),point:row.querySelector('[name=point]').value.trim(),quantity:row.querySelector('[name=qty]').valueAsNumber}))});
 form.oninput=invalid;
 form.onsubmit=e=>{
  e.preventDefault();invalid();if(!valid())return;
  try{
   const draft=read(),p=priceSites(draft);
   if(p.until&&Date.parse(p.until)<=Date.now())throw Error('PROMOTION_PERIOD');
   const confirmed=action(t('Publier dans la vitrine du groupe','Publish in the group shop'),async()=>{
     if(!valid()||!confirmed.isConnected||JSON.stringify(read())!==JSON.stringify(draft))return;
     const controls=[...form.elements];controls.forEach(x=>x.disabled=true);
     try{
       const saved=await app.promotionSites('publish',draft);
       if(!valid())return;
       review.replaceChildren();sites.replaceChildren();form.reset();add();
       status.textContent=saved.code+' · '+saved.lots.length+t(' sites confirmés.',' sites confirmed.');await reload();
     }catch(err){if(valid())status.textContent=explain(err,t)}
     finally{controls.forEach(x=>x.disabled=false)}
   },true);
   review.append(el('h4',p.code+' · '+p.sites.length+t(' sites · ',' sites · ')+p.volume+' '+p.unit),facts([
     [t('Client par unité','Buyer per unit'),fmt(p.price.unitPrice)],[t('Net vendeur par unité','Seller per unit'),fmt(p.price.sellerNet)],
     [t('Part Eco par unité','Eco per unit'),fmt(p.price.ecoFee)],[t('Marge par unité','Margin per unit'),fmt(p.margin)],
     [t('Économie des acheteurs','Buyer savings'),fmt(p.saving)],[t('Remise totale engagée','Total allocated discount'),fmt(p.reduction)],
     [t('Budget non affecté','Unallocated budget'),fmt(draft.budget-p.reduction)],[t('Eco si tout est livré','Eco if fully delivered'),fmt(p.eco)]]),
     el('p',t('Cinq points du prix de référence reviennent à Eco. Les montants restent prévisionnels jusqu’à la livraison.','Five points of the reference price go to Eco. Amounts remain projections until delivery.')),confirmed);
  }catch(err){status.textContent=explain(err,t)}
 };
}

function report(host,items,t,fmt){
 const states={PAUSED:t('Suspendu','Paused'),ACTIVE:t('Ouvert','Open'),ENDED:t('Terminé','Ended'),PLANNED:t('À venir','Upcoming')};
 for(const {code,sites,totals:x,capitals} of items){
   const box=el('article',undefined,'item promo-overview');
   box.append(el('h3',code+' · '+sites[0].label),el('p',sites.length+t(' points · ',' points · ')+capitals+t(' / 10 chefs-lieux régionaux couverts',' / 10 regional capitals covered')),
     facts([[t('Disponibles','Available'),x.available],[t('Réservées','Reserved'),x.reserved],[t('Unités nettes livrées','Net units delivered'),x.net],
       [t('Bons ouverts / émis','Open / issued vouchers'),x.open+' / '+x.issued],[t('Total client','Buyer total'),fmt(x.customer)],[t('Net vendeur','Seller net'),fmt(x.seller)],
       [t('Part Eco','Eco share'),fmt(x.eco)],[t('Économies','Savings'),fmt(x.saving)],[t('Montant en litige','Disputed value'),fmt(x.held)]]),
     el('small',t('Livraisons moins retours, hors litiges. Ces montants ne confirment aucun encaissement.','Delivered less returns, excluding disputes. These amounts do not confirm payment.')));
   const more=el('details');more.append(el('summary',t('Voir les stocks et les bons par site','Stock and vouchers by site')));
   for(const a of sites){
     const point=el('article',undefined,'item');
     point.append(el('strong',a.city+' · '+a.point+' · '+states[a.state]),facts([
       [t('Stock / alloué','Stock / allocated'),a.stock+' / '+a.allocated],[t('Libre','Free'),a.available],[t('Réservé','Reserved'),a.reserved],[t('Quarantaine','Quarantine'),a.quarantine],
       [t('Livré / rendu / annulé','Delivered / returned / cancelled'),[a.delivered,a.returned,a.cancelled].join(' / ')],
       [t('Bons émis / ouverts / en litige','Issued / open / disputed'),[a.issued,a.open,a.disputed].join(' / ')],[t('Clients','Customers'),fmt(a.customer)],[t('Vendeur','Seller'),fmt(a.seller)],['Eco',fmt(a.eco)]]));more.append(point);
   }
   box.append(more);host.append(box);
 }
}
function voucher(o,t,fmt){
 const d=o.data,left=Number(d.quantity)-Number(d.deliveredQuantity)-Number(d.cancelledQuantity??0);
 const box=el('article',undefined,'item promo-voucher');
 box.append(el('strong',d.promotionCode+' · '+d.promotionCity+' · '+d.promotionPoint),el('code',d.voucherRef),
   el('p',t('Quantité restant à retirer','Quantity to collect')+' · '+left+' · '+fmt(d.unitPrice)+t(' par unité',' per unit')),
   el('small',t('Bon de réservation. Le vendeur doit contrôler le solde en ligne avant la remise.','Reservation only. Seller must check remaining units online before collection.')));
 const text=Array.from(box.children).map(x=>x.textContent).join('\n');
 box.append(action(t('Enregistrer le bon','Save voucher'),()=>download(d.voucherRef+'.txt',text)));return box;
}
export function mountPromotions({root,app,isManager,tx:t,fmt,refresh}){
 const scope=()=>JSON.stringify([app.currentTenant(),app.currentActor(),app.activeGroup(),isManager()]);
 const captured=scope(),valid=()=>root.isConnected&&root.dataset.owner===captured&&scope()===captured;
 root.dataset.owner=captured;root.replaceChildren();
 const catalog=el('div',undefined,'promo-catalog'),summary=el('div'),tickets=el('div'),note=el('output');
 note.setAttribute('role','status');let epoch=0;
 const city=field(root,t('Chercher un article, un site ou une ville','Find a product, site or city'),'saleSearch','search');
 city.oninput=()=>{const s=localityKey(city.value);for(const row of catalog.children)row.hidden=!localityKey(row.textContent).includes(s)};
 const reload=async()=>{
   if(!valid())return;
   const id=++epoch;note.textContent=t('Actualisation…','Refreshing…');
   try{
     const [shop,buys,totals]=await Promise.all([app.groupStorefront(),app.myPurchases(),isManager()?app.promotionSites('list'):null]);
     if(!valid()||id!==epoch)return;
     const choices=shop.items.filter(x=>x.promotionCode);
     note.textContent=choices.length?'':t('Aucun lot promotionnel publié dans ce groupe.','No promotion published in this group.');
     summary.replaceChildren();catalog.replaceChildren();tickets.replaceChildren();
     if(totals)report(summary,totals.items,t,fmt);
     for(const order of buys.filter(x=>x.groupId===app.activeGroup()&&x.data.voucherRef))tickets.append(voucher(order,t,fmt));
     for(const a of choices){
       const row=el('article',undefined,'item');
       row.append(el('strong',a.name+' · '+a.promotionCity+' · '+a.promotionPoint),el('div',fmt(a.unitPrice)+' / '+a.unit+' · −'+a.clientDiscount+' %'),el('small',a.availableNow?a.available+t(' disponibles',' available'):t('Période de vente fermée','Outside sale period')));
       if(a.availableNow&&a.available){
         const qty=field(row,t('Quantité à réserver','Quantity to reserve'),'reserveQty','number','1');qty.min=1;qty.max=a.available;qty.required=true;
         let key;
         const book=action(t('Réserver sans paiement','Reserve without payment'),async()=>{
           if(!valid()||!row.isConnected||!qty.reportValidity())return;
           const n=qty.valueAsNumber;
           if(!key||n!==key.quantity)key={quantity:n,idempotencyKey:crypto.randomUUID(),unitPrice:a.unitPrice,stockItemId:a.id};
           qty.disabled=true;
           try{
             const saved=await app.promotionSites('reserve',key);
             if(!valid())return;
             const receipt=voucher(saved,t,fmt);row.replaceChildren(receipt);await refresh();
           }catch(e){if(valid())note.textContent=explain(e,t)}finally{qty.disabled=false}
         },true);row.append(book);
       }
       catalog.append(row);
     }
     city.oninput();
   }catch(e){if(valid()&&id===epoch)note.textContent=explain(e,t)}
 };
 if(isManager()){
   prepare(root,{t,fmt,app,valid,reload:refresh});
   const search=field(root,t('Retrouver un bon par sa référence complète','Find a voucher by its full reference'),'voucherSearch','search');
   root.append(action(t('Ouvrir la commande du bon','Open voucher order'),()=>{
     const matches=[...document.querySelectorAll('#marketRecords [data-voucher-ref]')].filter(x=>x.dataset.voucherRef===search.value.trim().toUpperCase());
     if(!valid()||matches.length!==1){note.textContent=t('Bon introuvable. Actualisez puis vérifiez la référence.','Voucher not found. Refresh and check the reference.');return}
     matches[0].scrollIntoView({block:'center'});matches[0].querySelector('select')?.focus({preventScroll:true});
   }));
 }
 root.append(action(t('Actualiser les sites et les bons','Refresh sites and vouchers'),reload),note,tickets,summary,catalog);
 void reload();return reload;
}
