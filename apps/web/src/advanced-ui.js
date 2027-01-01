import {bindEcoOffer} from './eco-offer-ui.js';
import {clearMarketQuoteBoard,renderMarketQuoteBoard,appendGroupBuyCard} from './market-quotes-ui.js';
import {appendMarketOrderCard} from './market-order-board.js';
import {openWhatsAppShare,focusEcoShareTarget} from './share-out.js';
const el=id=>document.getElementById(id);
const value=id=>String(el(id)?.value??'').trim();
const number=id=>Number(value(id));
const opt=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o;};
const card=(title,meta,body='')=>{const a=document.createElement('article');a.className='item';const h=document.createElement('strong');h.textContent=title;a.append(h);if(body){const p=document.createElement('p');p.textContent=body;a.append(p);}if(meta){const s=document.createElement('small');s.textContent=meta;a.append(s);}return a;};

export const mountAdvancedUI=({app,notify,showError,getMembers,fmt,translate,isManager=()=>false})=>{
  let importBatch=null;
  const tx=(fr,en)=>translate(fr,en);
  const run=async(fn)=>{try{await fn();}catch(e){showError(e);}};
  const attachWhatsAppShare=(node,item,kind,summary='')=>{
    if(!node||!item?.id||!app.activeGroup())return node;
    node.dataset.ecoShareKind=kind;node.dataset.ecoShareId=item.id;
    const share=document.createElement('button');share.type='button';share.className='secondary';share.textContent=tx('Partager WhatsApp','Share on WhatsApp');
    share.onclick=()=>{const payload=openWhatsAppShare({view:'ecosystem',anchor:'socialCommercePanel',kind,groupId:app.activeGroup(),objectId:item.id,title:item.title||tx('Objet Eco-System','Eco-System item'),summary});void app.recordEcoPulse({itemId:item.id,itemKind:kind,action:'SHARE',source:'whatsapp',groupId:app.activeGroup(),tags:['share-out','whatsapp']}).catch(()=>{});notify(tx('WhatsApp ouvert · ','WhatsApp opened · ')+payload.refCode);};
    node.append(share);return node;
  };

  const refillMembers=()=>{
    const items=getMembers();
    for(const id of ['expectedMember','savingsMember','solidarityMember']){
      const s=el(id);if(!s)continue;const current=s.value;s.replaceChildren(opt('',tx('Choisir un membre','Choose a member')));
      for(const m of items)s.append(opt(m.id,m.displayName));if(items.some(m=>m.id===current))s.value=current;
    }
  };

  const renderArrears=async()=>{
    const root=el('arrearsList');if(!root||!app.activeGroup())return;const rows=await app.arrears();root.replaceChildren();
    if(!rows.length){root.append(card(tx('Aucun attendu arrivé à échéance','No due expectation'),'',tx('Aucun impayé calculé.','No calculated arrears.')));return;}
    for(const r of rows){
      const a=card(r.title,String(r.status),tx('Attendu','Expected')+' '+fmt(r.expected)+' · '+tx('affecté','allocated')+' '+fmt(r.allocated)+' · '+tx('reste','outstanding')+' '+fmt(r.outstanding));
      root.append(a);
    }
  };

  const renderSavings=async()=>{
    const root=el('savingsList');if(!root||!app.activeGroup())return;
    const rows=(await app.listWorkspaceRecords('RUBRIC.SAVINGS',app.activeGroup())).filter(r=>r.data.specializedKind==='SAVINGS_PLAN');root.replaceChildren();
    for(const p of rows){
      const pos=await app.savingsPosition(p.id);const a=card(p.title,tx('Solde','Balance')+' '+fmt(Number(pos.balance)),tx('Objectif','Target')+' '+fmt(Number(pos.targetAmount??0)));
      const dep=document.createElement('button');dep.type='button';dep.textContent=tx('Déposer','Deposit');dep.onclick=()=>void run(async()=>{const raw=prompt(tx('Montant du dépôt','Deposit amount'),'10000');if(raw===null)return;await app.depositSavings(p.id,Number(raw));await renderSavings();notify(tx('Dépôt enregistré.','Deposit recorded.'));});
      const wd=document.createElement('button');wd.type='button';wd.textContent=tx('Retirer','Withdraw');wd.onclick=()=>void run(async()=>{const raw=prompt(tx('Montant du retrait','Withdrawal amount'),'5000');if(raw===null)return;await app.withdrawSavings(p.id,Number(raw));await renderSavings();notify(tx('Retrait enregistré.','Withdrawal recorded.'));});
      a.append(dep,wd);root.append(a);
    }
  };

  const renderCustody=async()=>{
    const root=el('custodyList');if(!root||!app.activeGroup())return;
    const rows=(await app.listWorkspaceRecords(undefined,app.activeGroup())).filter(r=>r.data.specializedKind==='CUSTODY_ACCOUNT');root.replaceChildren();
    for(const x of rows){
      const position=await app.custodyPosition(x.id).catch(()=>({balance:0,currency:String(x.data.currency??'XAF'),internalOnly:true}));
      const a=card(x.title,tx('Détenteur','Holder')+': '+String(x.data.holder??''),tx('Solde interne','Internal balance')+': '+fmt(Number(position.balance??0))+' '+String(position.currency??'XAF'));
      const note=document.createElement('p');note.className='hint';note.textContent=tx('Dépôt / custody interne Eco-System : transfert comptable caisse ↔ dépôt. Ce n’est pas le Wallet multi-rubriques, ni Mobile Money, ni un compte bancaire externe.','Eco-System internal custody: accounting transfer cashbox ↔ custody. It is not the multi-rubric Wallet, Mobile Money, or an external bank account.');a.append(note);
      const send=document.createElement('button');send.type='button';send.textContent=tx('Confier des espèces','Send cash');send.onclick=()=>void run(async()=>{const raw=prompt(tx('Montant à confier','Amount to send'),'10000');if(raw===null)return;await app.sendToCustody(x.id,Number(raw));notify(tx('Mouvement comptabilisé.','Movement posted.'));await renderCustody();});
      const back=document.createElement('button');back.type='button';back.textContent=tx('Retour en caisse','Return to cashbox');back.onclick=()=>void run(async()=>{const raw=prompt(tx('Montant restitué','Returned amount'),'10000');if(raw===null)return;await app.returnFromCustody(x.id,Number(raw));notify(tx('Retour comptabilisé.','Return posted.'));await renderCustody();});
      a.append(send,back);root.append(a);
    }
  };

  const renderSolidarity=async()=>{
    const root=el('solidarityList');if(!root||!app.activeGroup())return;
    const rows=(await app.listWorkspaceRecords('SOLIDARITY.FUND',app.activeGroup())).filter(r=>r.data.specializedKind==='SOLIDARITY_CASE');root.replaceChildren();
    for(const x of rows){
      const a=card(x.title,String(x.data.state??''),tx('Montant approuvé','Approved amount')+' '+fmt(Number(x.data.approvedAmount??0)));
      const fund=document.createElement('button');fund.type='button';fund.textContent=tx('Alimenter le fonds','Fund');fund.onclick=()=>void run(async()=>{const raw=prompt(tx('Montant versé au fonds','Amount funded'),'10000');if(raw===null)return;await app.fundSolidarity(x.id,Number(raw));notify(tx('Fonds alimenté.','Fund credited.'));});
      const pay=document.createElement('button');pay.type='button';pay.textContent=tx('Décaisser l’aide','Disburse support');pay.onclick=()=>void run(async()=>{const raw=prompt(tx('Montant de l’aide','Support amount'),'10000');if(raw===null)return;await app.disburseSolidarity(x.id,Number(raw));notify(tx('Aide décaissée et tracée.','Support disbursed and traced.'));});
      a.append(fund,pay);root.append(a);
    }
  };

  const marketRows=async()=>app.activeGroup()?(await app.listWorkspaceRecords(undefined,app.activeGroup())).filter(r=>r.tags.includes('market-engine')):[];
  const marketScope=()=>JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]);
  let requestedMarket=0,boardOwner='',promoOwner='',promoRefresh;
  const area=el('ecoSiteSales'),panel=el('ecoSalesBody');
  const resetSales=()=>{if(panel){panel.replaceChildren();delete panel.dataset.owner;}promoOwner='';promoRefresh=undefined};
  const attachSales=async()=>{
    if(!area?.open||!panel||!app.activeGroup())return;
    const owner=marketScope()+isManager();
    if(promoOwner===owner){if(promoRefresh)await promoRefresh();return;}
    resetSales();promoOwner=owner;
    try{
      const {mountPromotions}=await import('./promotion-sites.js');
      if(promoOwner===owner&&owner===marketScope()+isManager())promoRefresh=mountPromotions({root:panel,app,isManager,tx,fmt,refresh:renderMarket});
    }catch(e){if(promoOwner===owner){resetSales();showError(e)}}
  };
  area?.addEventListener('toggle',()=>void attachSales());
  window.addEventListener('eco:context-changed',()=>{
    if(promoOwner!==marketScope()+isManager())resetSales();
    if(boardOwner!==marketScope()||!isManager()){
      requestedMarket++;boardOwner='';clearMarketQuoteBoard(el('marketQuoteBoard'));
    }
  });
  const renderMarket=async()=>{
    const revision=++requestedMarket,captured=marketScope();
    if(!app.activeGroup()){clearMarketQuoteBoard(el('marketQuoteBoard'));return;}
    const rows=await marketRows();
    if(revision!==requestedMarket||captured!==marketScope())return;
    boardOwner=captured;void attachSales();
    const stocks=rows.filter(r=>r.data.marketKind==='STOCK_ITEM'),orders=rows.filter(r=>r.data.marketKind==='MARKET_ORDER'),buys=rows.filter(r=>r.data.marketKind==='GROUP_BUY');
    for(const id of ['orderStockItem','groupBuyStock']){const s=el(id);if(!s)continue;const current=s.value;s.replaceChildren();if(id==='groupBuyStock')s.append(opt('',tx('Sans article lié','No linked item')));for(const x of stocks)s.append(opt(x.id,x.title+(x.data.promotionCode?' · '+x.data.variant:'')));if([...s.options].some(o=>o.value===current))s.value=current;}
    const buyerSelect=el('orderBuyer');if(buyerSelect){const selected=buyerSelect.value;buyerSelect.replaceChildren(opt('',tx('Aucun compte lié','No linked account')));for(const m of getMembers().filter(m=>m.status==='active'&&m.userId))buyerSelect.append(opt(m.userId,m.displayName||m.name||m.userId));if([...buyerSelect.options].some(o=>o.value===selected))buyerSelect.value=selected;}
    renderMarketQuoteBoard({root:el('marketQuoteBoard'),app,stocks,quotes:rows.filter(x=>x.data.marketKind==='MARKET_QUOTE'),orders,isManager,tx,fmt,refresh:renderMarket,notify,showError});
    const root=el('marketRecords');if(root){root.replaceChildren();for(const x of stocks)root.append(card(x.title,tx('Stock','Stock')+': '+String(x.data.quantity??0)+' · '+tx('réservé','reserved')+': '+String(x.data.reserved??0),String(x.data.sku??'')));
      if(isManager())for(const x of orders)appendMarketOrderCard({root,app,order:x,tx,fmt,isManager,refresh:renderMarket,notify,showError});
    }
    const br=el('groupBuyList');if(br){br.replaceChildren();for(const campaign of buys)appendGroupBuyCard({root:br,app,campaign,getMembers,isManager,tx,fmt,refresh:renderMarket,notify,showError});}
  };


  const parseProcurementLines=raw=>String(raw??'').split(/\n+/).map(x=>x.trim()).filter(Boolean).map(line=>{const [sku,label,q,c]=line.split('|').map(x=>x.trim());const quantity=Number(q),unitCost=Number(c);if(!label||!Number.isSafeInteger(quantity)||quantity<=0||!Number.isSafeInteger(unitCost)||unitCost<0)throw Error('INVALID_PROCUREMENT_LINE');return{sku:sku||undefined,label,quantity,unitCost};});
  const parseTiers=value=>String(value??'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>{const [q,p]=x.split(':').map(Number);if(!Number.isSafeInteger(q)||q<=0||!Number.isSafeInteger(p)||p<0)throw Error('INVALID_DEAL_TIERS');return{minQuantity:q,unitPrice:p};});
  const localIso=id=>{const raw=value(id);return raw?new Date(raw).toISOString():'';};
  const renderSmartProcurement=async()=>{
    const supplierList=el('marketSupplierList'),supplierSelect=el('marketProcurementSupplier'),root=el('marketProcurementList');if(!root||!app.activeGroup())return;
    const data=await app.marketProcurement().catch(()=>({procurements:[],credits:[],suppliers:[]}));supplierList?.replaceChildren();
    if(supplierSelect){const current=supplierSelect.value;supplierSelect.replaceChildren(opt('',tx('Choisir un fournisseur','Choose supplier')));for(const s of data.suppliers??[])supplierSelect.append(opt(s.id,s.title));if([...supplierSelect.options].some(o=>o.value===current))supplierSelect.value=current;}
    for(const s of data.suppliers??[]){supplierList?.append(card(s.title,String(s.data.supplierState??'ACTIVE'),[s.data.locality,s.data.paymentTerms,s.data.verifiedEvidenceRef?tx('preuve renseignée','evidence recorded'):''].filter(Boolean).join(' · ')));}
    if(supplierList&&!supplierList.childNodes.length)supplierList.append(card(tx('Aucun fournisseur','No supplier'),'',''));
    root.replaceChildren();
    for(const p of data.procurements??[]){const a=card(p.title,String(p.data.state),tx('Marchandises','Goods')+' '+fmt(Number(p.data.goodsCost))+' · '+tx('coût rendu','landed cost')+' '+fmt(Number(p.data.landedCost)));const acts=document.createElement('div');acts.className='actions';
      const lines=(()=>{try{return JSON.parse(String(p.data.linesJson??'[]'));}catch{return[];}})(),received=(()=>{try{return JSON.parse(String(p.data.receivedLinesJson??'[]'));}catch{return[];}})();
      if(isManager()&&!['RECEIVED','CLOSED'].includes(String(p.data.state))){const receive=document.createElement('button');receive.type='button';receive.textContent=tx('Recevoir le restant','Receive outstanding');receive.onclick=()=>void run(async()=>{const remaining=lines.map((line,i)=>({lineIndex:i,quantity:Number(line.quantity)-received.filter(r=>r.lineIndex===i).reduce((n,r)=>n+Number(r.quantity),0)})).filter(x=>x.quantity>0);if(!remaining.length){notify(tx('Tout est déjà reçu.','Everything is already received.'));return;}await app.receiveMarketProcurement(p.id,{lines:remaining,stockOwnership:'COMMERCIAL'});await Promise.all([renderSmartProcurement(),renderMarket()]);});acts.append(receive);}
      if(isManager()){const invoice=document.createElement('button');invoice.type='button';invoice.textContent=tx('Ajouter facture','Add invoice');invoice.onclick=()=>void run(async()=>{const invoiceRef=prompt(tx('Référence facture','Invoice reference'),'')?.trim();if(!invoiceRef)return;const amount=Number(prompt(tx('Montant facture XAF','Invoice amount XAF'),String(p.data.landedCost??0)));const evidenceRef=prompt(tx('Preuve / fichier / référence','Evidence / file / reference'),'')?.trim();if(!evidenceRef)return;await app.recordMarketSupplierInvoice(p.id,{invoiceRef,amount,currency:'XAF',evidenceRef});await renderSmartProcurement();});acts.append(invoice);
        const creditNote=document.createElement('button');creditNote.type='button';creditNote.textContent=tx('Avoir fournisseur','Supplier credit note');creditNote.onclick=()=>void run(async()=>{const amount=Number(prompt(tx('Montant de l’avoir','Credit note amount'),'0'));if(!amount)return;const reason=prompt(tx('Motif','Reason'),'')?.trim();const evidenceRef=prompt(tx('Preuve','Evidence'),'')?.trim();if(!reason||!evidenceRef)return;await app.issueMarketSupplierCreditNote(p.id,{amount,reason,evidenceRef});await renderSmartProcurement();});acts.append(creditNote);
      }
      const life=await app.marketProcurementLifecycle(p.id).catch(()=>null);if(life){for(const inv of life.invoices??[]){const box=card(tx('Facture ','Invoice ')+String(inv.data.invoiceRef),fmt(Number(inv.data.amount)),String(inv.data.state));if(isManager()){const rec=document.createElement('button');rec.type='button';rec.textContent=tx('Rapprocher au coût rendu','Reconcile with landed cost');rec.onclick=()=>void run(async()=>{const diff=Number(inv.data.amount)-Number(p.data.landedCost),note=diff===0?'':(prompt(tx('Justification de l’écart','Variance justification'),'')??'');await app.reconcileMarketSupplierInvoice(p.id,inv.id,note);await renderSmartProcurement();});box.append(rec);}a.append(box);}for(const r of life.reconciliations??[])a.append(card(tx('Rapprochement facture','Invoice reconciliation'),String(r.data.state),tx('Écart','Variance')+' '+fmt(Number(r.data.difference))));for(const n of life.creditNotes??[])a.append(card(tx('Avoir','Credit note'),fmt(Number(n.data.amount)),String(n.data.reason)));}
      if(acts.childNodes.length)a.append(acts);root.append(a);
    }
    for(const c of data.credits??[]){const outstanding=Math.max(0,Number(c.data.principal??0)-Number(c.data.paidAmount??0)),a=card(tx('Crédit fournisseur','Supplier credit')+' · '+String(c.data.procurementId),String(c.data.state),tx('Principal','Principal')+' '+fmt(Number(c.data.principal))+' · '+tx('reste','outstanding')+' '+fmt(outstanding)+' · '+tx('échéance','due')+' '+String(c.data.dueAt??''));if(isManager()&&outstanding>0){const b=document.createElement('button');b.type='button';b.textContent=tx('Enregistrer règlement','Record payment');b.onclick=()=>void run(async()=>{const amount=Number(prompt(tx('Montant réglé','Paid amount'),String(outstanding)));if(!amount)return;const ledgerEntryId=String(c.data.debtorType)==='GROUP'?(prompt(tx('ID de l’écriture Ledger qui prouve le règlement','Ledger entry ID proving payment'),'')?.trim()??''):undefined;const reference=prompt(tx('Référence paiement','Payment reference'),'')??'';await app.paySupplierCredit(c.id,{amount,ledgerEntryId,reference});await renderSmartProcurement();});a.append(b);}root.append(a);}
    if(!root.childNodes.length)root.append(card(tx('Aucun approvisionnement','No procurement'),'',''));
  };

  const renderSocialCommerce=async()=>{
    const flashRoot=el('socialFlashList'),requestRoot=el('socialRequestList'),dealRoot=el('socialDealList'),liveRoot=el('socialLiveList');if(!flashRoot||!app.activeGroup())return;
    const data=await app.socialCommerce();
    flashRoot.replaceChildren();for(const x of (data.flashOffers??[]).filter(x=>String(x.data.state)!=='CLOSED')){const a=card(x.title,String(x.data.flashKind)+' · '+String(x.data.state),String(x.data.quantity)+' '+String(x.data.unit)+' · '+fmt(Number(x.data.unitPrice))+' · '+String(x.data.reason));attachWhatsAppShare(a,x,'market-flash',String(x.data.quantity)+' '+String(x.data.unit)+' · '+fmt(Number(x.data.unitPrice)));if(isManager()){const b=document.createElement('button');b.type='button';b.textContent=tx('Clôturer','Close');b.onclick=()=>void run(async()=>{const reason=prompt(tx('Motif de clôture','Closing reason'),'')??'';await app.closeFlashOffer(x.id,reason);await renderSocialCommerce();});a.append(b);}flashRoot.append(a);}if(!flashRoot.childNodes.length)flashRoot.append(card(tx('Aucune offre urgente','No urgent offer'),'',''));

    requestRoot?.replaceChildren();for(const x of data.requests??[]){const state=String(x.data.requestState),a=card(x.title,state,String(x.data.quantity)+' '+String(x.data.unit)+' · '+String(x.data.category)+(x.data.sourceType==='PREDICTION'?tx(' · prévision',' · prediction'):''));attachWhatsAppShare(a,x,'market-request',String(x.data.quantity)+' '+String(x.data.unit)+' · '+String(x.data.category));const acts=document.createElement('div');acts.className='actions';
      if(isManager()&&state==='DRAFT'&&x.data.sourceType==='PREDICTION'&&x.data.humanAccepted!==true){const b=document.createElement('button');b.type='button';b.textContent=tx('Accepter humainement la prévision','Human accept prediction');b.onclick=()=>void run(async()=>{await app.acceptPredictedMarketRequest(x.id);await renderSocialCommerce();});acts.append(b);}
      if(isManager()&&state==='DRAFT'&&(x.data.sourceType!=='PREDICTION'||x.data.humanAccepted===true)){const b=document.createElement('button');b.type='button';b.textContent=tx('Ouvrir la demande','Open request');b.onclick=()=>void run(async()=>{await app.openMarketRequest(x.id);await renderSocialCommerce();});acts.append(b);}
      if(isManager()&&['OPEN','RESPONSES'].includes(state)){const b=document.createElement('button');b.type='button';b.textContent=tx('Ajouter une réponse fournisseur','Add supplier response');b.onclick=()=>void run(async()=>{const supplierRef=prompt(tx('Référence fournisseur','Supplier reference'),'')?.trim();if(!supplierRef)return;const price=Number(prompt(tx('Prix total proposé XAF','Proposed total price XAF'),'0'));const availableQuantity=Number(prompt(tx('Quantité disponible','Available quantity'),String(x.data.quantity??1)));const conditions=prompt(tx('Conditions','Conditions'),'')??'';const evidenceRef=prompt(tx('Preuve / devis','Evidence / quote'),'')??'';await app.respondMarketRequest(x.id,{supplierRef,price,availableQuantity,conditions,evidenceRef,currency:'XAF'});await renderSocialCommerce();});acts.append(b);}
      const responses=(data.responses??[]).filter(r=>String(r.data.requestId)===x.id);for(const response of responses){const rr=card(tx('Réponse ','Response ')+String(response.data.supplierRef),String(response.data.responseState),fmt(Number(response.data.price))+' · '+String(response.data.availableQuantity)+' '+String(x.data.unit));if(isManager()&&['RESPONSES','SHORTLIST'].includes(state)&&String(response.data.responseState)==='SUBMITTED'){const sb=document.createElement('button');sb.type='button';sb.textContent=tx('Présélectionner','Shortlist');sb.onclick=()=>void run(async()=>{await app.shortlistMarketResponse(x.id,response.id);await renderSocialCommerce();});rr.append(sb);}if(isManager()&&['RESPONSES','SHORTLIST'].includes(state)&&['SUBMITTED','SHORTLISTED'].includes(String(response.data.responseState))){const sel=document.createElement('button');sel.type='button';sel.className='primary';sel.textContent=tx('Sélectionner','Select');sel.onclick=()=>void run(async()=>{await app.selectMarketResponse(x.id,response.id);await renderSocialCommerce();});rr.append(sel);}a.append(rr);}
      if(isManager()&&state==='SELECTED'){const b=document.createElement('button');b.type='button';b.textContent=tx('Passer en exécution','Start fulfillment');b.onclick=()=>void run(async()=>{await app.transitionMarketRequest(x.id,'FULFILLMENT',tx('Exécution confirmée','Fulfillment confirmed'));await renderSocialCommerce();});acts.append(b);}
      if(isManager()&&['SELECTED','FULFILLMENT'].includes(state)){const d=document.createElement('button');d.type='button';d.textContent=tx('Signaler litige','Dispute');d.onclick=()=>void run(async()=>{await app.transitionMarketRequest(x.id,'DISPUTED',prompt(tx('Motif','Reason'),'')??'');await renderSocialCommerce();});acts.append(d);}
      if(isManager()&&['FULFILLMENT','DISPUTED'].includes(state)){const b=document.createElement('button');b.type='button';b.textContent=tx('Clôturer avec preuve','Close with evidence');b.onclick=()=>void run(async()=>{const note=prompt(tx('Preuve / note de clôture','Closing evidence / note'),'')??'';await app.transitionMarketRequest(x.id,'CLOSED',note);await renderSocialCommerce();});acts.append(b);}
      if(acts.childNodes.length)a.append(acts);requestRoot?.append(a);
    }if(requestRoot&&!requestRoot.childNodes.length)requestRoot.append(card(tx('Aucune demande','No request'),'',''));

    dealRoot?.replaceChildren();for(const x of data.deals??[]){const state=String(x.data.dealState),a=card(x.title,state,tx('Prix actuel','Current price')+' '+fmt(Number(x.data.effectiveUnitPrice))+' · '+tx('engagé réel','real committed')+' '+String(x.data.committedQuantity??0)+' / '+String(x.data.quantity));attachWhatsAppShare(a,x,'market-deal',tx('Prix actuel','Current price')+' '+fmt(Number(x.data.effectiveUnitPrice))+' · '+String(x.data.availability??''));const acts=document.createElement('div');acts.className='actions';
      if(isManager()&&state==='DRAFT'){const b=document.createElement('button');b.type='button';b.textContent=tx('Publier le Deal','Open deal');b.onclick=()=>void run(async()=>{await app.openDeal(x.id);await renderSocialCommerce();});acts.append(b);}
      if(state==='OPEN'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent=tx('M’engager sur une quantité','Commit quantity');b.onclick=()=>void run(async()=>{const q=Number(prompt(tx('Quantité réellement souhaitée','Real quantity wanted'),'1'));if(!q)return;await app.commitDealQuantity(x.id,q);await renderSocialCommerce();});acts.append(b);}
      if(isManager()&&state==='OPEN'){const b=document.createElement('button');b.type='button';b.textContent=tx('Passer en exécution','Start fulfillment');b.onclick=()=>void run(async()=>{await app.transitionDeal(x.id,'FULFILLMENT');await renderSocialCommerce();});acts.append(b);}
      if(isManager()&&['OPEN','FULFILLMENT'].includes(state)){const d=document.createElement('button');d.type='button';d.textContent=tx('Litige','Dispute');d.onclick=()=>void run(async()=>{await app.transitionDeal(x.id,'DISPUTED',prompt(tx('Motif','Reason'),'')??'');await renderSocialCommerce();});acts.append(d);}
      if(isManager()&&['OPEN','FULFILLMENT','DISPUTED'].includes(state)){const c=document.createElement('button');c.type='button';c.textContent=tx('Clôturer','Close');c.onclick=()=>void run(async()=>{await app.transitionDeal(x.id,'CLOSED',prompt(tx('Preuve / note','Evidence / note'),'')??'');await renderSocialCommerce();});acts.append(c);}a.append(acts);dealRoot?.append(a);
    }if(dealRoot&&!dealRoot.childNodes.length)dealRoot.append(card(tx('Aucun Deal','No deal'),'',''));

    const hubSelect=el('socialLiveHub'),dealSelect=el('socialLiveDeal');if(hubSelect){const cur=hubSelect.value;hubSelect.replaceChildren(opt('',tx('Aucun','None')));for(const h of await app.listCommunityHubs().catch(()=>[]))hubSelect.append(opt(h.id,h.title));if([...hubSelect.options].some(o=>o.value===cur))hubSelect.value=cur;}if(dealSelect){const cur=dealSelect.value;dealSelect.replaceChildren(opt('',tx('Aucun','None')));for(const d of data.deals??[])dealSelect.append(opt(d.id,d.title));if([...dealSelect.options].some(o=>o.value===cur))dealSelect.value=cur;}
    liveRoot?.replaceChildren();for(const x of data.liveMarkets??[]){const state=String(x.data.liveState),a=card(x.title,state,String(x.data.mode)+' · '+new Date(String(x.data.scheduledAt)).toLocaleString());attachWhatsAppShare(a,x,'live-market',String(x.data.mode)+' · '+new Date(String(x.data.scheduledAt)).toLocaleString());const acts=document.createElement('div');acts.className='actions';if(isManager()&&state==='DRAFT'){const b=document.createElement('button');b.type='button';b.textContent=tx('Programmer','Schedule');b.onclick=()=>void run(async()=>{await app.setLiveMarketState(x.id,'SCHEDULED');await renderSocialCommerce();});acts.append(b);}if(isManager()&&state==='SCHEDULED'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent=tx('Passer en direct','Go live');b.onclick=()=>void run(async()=>{await app.setLiveMarketState(x.id,'LIVE');await app.publishLiveSignal?.('PRESENCE',{kind:'LIVE_MARKET',liveMarketId:x.id,state:'LIVE'}).catch(()=>{});await renderSocialCommerce();});acts.append(b);}if(isManager()&&['SCHEDULED','LIVE'].includes(state)){const b=document.createElement('button');b.type='button';b.textContent=tx('Clôturer le direct','Close live');b.onclick=()=>void run(async()=>{await app.setLiveMarketState(x.id,'CLOSED');await renderSocialCommerce();});acts.append(b);}a.append(acts);liveRoot?.append(a);}if(liveRoot&&!liveRoot.childNodes.length)liveRoot.append(card(tx('Aucune session Live','No Live session'),'',''));
  };

  const renderImport=()=>{
    const root=el('historicalImportPreview');if(!root)return;root.replaceChildren();if(!importBatch)return;
    root.append(card(importBatch.batch.title,String(importBatch.batch.data.completionState),tx('Empreinte','Fingerprint')+': '+String(importBatch.preview.fingerprint)+' · '+tx('lignes','rows')+': '+String(importBatch.preview.rowCount)+' · '+tx('anomalies','issues')+': '+String(importBatch.preview.issues.length)));
    el('historicalImportApprove').disabled=importBatch.preview.issues.length>0;el('historicalImportApply').disabled=true;
  };

  el('expectedContributionForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createExpectedContribution({membershipId:value('expectedMember'),title:value('expectedTitle'),dueAt:new Date(value('expectedDue')).toISOString(),amount:number('expectedAmount')});await renderArrears();notify(tx('Attendu créé.','Expectation created.'));});});
  el('arrearsRefresh')?.addEventListener('click',()=>void run(renderArrears));
  el('savingsPlanForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createSavingsPlan({membershipId:value('savingsMember'),name:value('savingsName'),targetAmount:value('savingsTarget')?number('savingsTarget'):undefined});await renderSavings();});});
  el('openingBalanceForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.recordOpeningBalance(number('openingBalanceAmount'),value('openingBalanceNote'));notify(tx('Solde d’ouverture comptabilisé.','Opening balance posted.'));});});
  el('custodyForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createCustody({name:value('custodyName'),holder:value('custodyHolder')});await renderCustody();});});
  el('solidarityForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createSolidarityCase({beneficiaryMembershipId:value('solidarityMember'),title:value('solidarityTitle'),approvedAmount:number('solidarityApproved')});await renderSolidarity();});});
  if(area)area.querySelector('summary').textContent=tx('Ventes numériques · sites et bons','Online sales · sites and vouchers');
  bindEcoOffer(el('stockPrice'),el('stockDiscount'),el('stockSplit'));
  el('stockForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createStockItem({sku:value('stockSku'),name:value('stockName'),quantity:number('stockQuantity'),unit:value('stockUnit'),variant:value('stockVariant'),unitPrice:number('stockPrice'),sellerDiscount:value('stockDiscount')?number('stockDiscount'):undefined,deliveryTerms:value('stockDelivery'),availableAt:value('stockAvailableAt')?new Date(value('stockAvailableAt')).toISOString():undefined,availableUntil:value('stockAvailableUntil')?new Date(value('stockAvailableUntil')).toISOString():undefined,published:Boolean(el('stockPublished')?.checked)});await renderMarket();});});
  let marketOrderAttempt,marketOrderPending=false;
  el('marketOrderForm')?.addEventListener('submit',e=>{e.preventDefault();if(marketOrderPending)return;const captured=JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]);const stockItemId=value('orderStockItem'),input={stockItemId,quantity:number('orderQuantity'),customerRef:value('orderCustomer'),buyerUserId:value('orderBuyer')||undefined,unitPrice:value('orderUnitPrice')?number('orderUnitPrice'):undefined},fingerprint=captured+JSON.stringify(input);if(!marketOrderAttempt||marketOrderAttempt.fingerprint!==fingerprint)marketOrderAttempt={fingerprint,key:crypto.randomUUID()};marketOrderPending=true;const button=e.target.querySelector('button[type=submit],button.primary');if(button)button.disabled=true;void run(async()=>{try{await app.createMarketOrder({...input,idempotencyKey:marketOrderAttempt.key});if(captured!==JSON.stringify([app.currentActor(),app.currentTenant(),app.activeGroup()]))return;if(!marketOrderAttempt.observed){marketOrderAttempt.observed=true;void app.recordEcoPulse({itemId:stockItemId,itemKind:'shop-item',action:'PURCHASE_INTENT',source:'group-shop',groupId:app.activeGroup(),tags:['marketplace','order']}).catch(()=>{});}await renderMarket();notify(tx('Commande confirmée ; prix conservé.','Order confirmed; agreed price retained.'));}finally{marketOrderPending=false;if(button)button.disabled=false;}});});
  el('groupBuyForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createGroupBuy({title:value('groupBuyTitle'),stockItemId:value('groupBuyStock')||undefined,thresholdQuantity:number('groupBuyThreshold'),deadline:new Date(value('groupBuyDeadline')).toISOString(),sharedCosts:value('groupBuySharedCosts')?number('groupBuySharedCosts'):null});await renderMarket();});});
  el('valueNetworkPresetActions')?.addEventListener('click',e=>{const b=e.target instanceof Element?e.target.closest('[data-value-network-preset]'):null;if(!b)return;window.dispatchEvent(new CustomEvent('eco:value-network-preset',{detail:{kind:b.dataset.valueNetworkPreset}}));document.getElementById('valueNetworkOperational')?.scrollIntoView({behavior:'smooth',block:'start'});});
  el('marketSupplierForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.registerMarketSupplier({name:value('marketSupplierName'),locality:value('marketSupplierLocality'),contactRef:value('marketSupplierContact'),paymentTerms:value('marketSupplierTerms'),verifiedEvidenceRef:value('marketSupplierEvidence')});e.target.reset();await renderSmartProcurement();notify(tx('Fournisseur enregistré.','Supplier saved.'));});});
  el('marketProcurementForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{const debtorType=value('marketProcurementDebtorType'),debtorRef=value('marketProcurementDebtorRef')||(debtorType==='GROUP'?app.activeGroup():'');if(!debtorRef)throw Error('DEBTOR_REFERENCE_REQUIRED');const credit=value('marketProcurementCreditDue');await app.createMarketProcurement({supplierId:value('marketProcurementSupplier'),debtorType,debtorRef,lines:parseProcurementLines(value('marketProcurementLines')),freight:number('marketProcurementFreight')||0,otherCosts:number('marketProcurementOther')||0,currency:'XAF',creditDueAt:credit?new Date(credit+'T23:59:59').toISOString():undefined});e.target.reset();await renderSmartProcurement();notify(tx('Approvisionnement créé avec coût rendu calculé.','Procurement created with landed cost.'));});});

  el('socialFlashForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createFlashOffer({kind:value('socialFlashKind'),title:value('socialFlashTitle'),reason:value('socialFlashReason'),condition:value('socialFlashCondition'),quantity:number('socialFlashQuantity'),unit:value('socialFlashUnit'),unitPrice:number('socialFlashPrice'),currency:'XAF',locality:value('socialFlashLocality'),expiresAt:localIso('socialFlashExpires'),evidenceRef:value('socialFlashEvidence')});e.target.reset();await renderSocialCommerce();notify(tx('Offre urgente publiée avec ses preuves et conditions.','Urgent offer published with evidence and conditions.'));});});
  el('socialRequestForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{const raw=value('socialRequestNeededBy');await app.createMarketRequest({title:value('socialRequestTitle'),category:value('socialRequestCategory'),quantity:number('socialRequestQuantity'),unit:value('socialRequestUnit'),locality:value('socialRequestLocality'),neededBy:raw?new Date(raw+'T23:59:59').toISOString():undefined,budgetMax:value('socialRequestBudget')?number('socialRequestBudget'):undefined,currency:'XAF',conditions:value('socialRequestConditions'),evidenceRef:value('socialRequestEvidence'),sourceType:value('socialRequestSource'),predictionReason:value('socialRequestPredictionReason')||undefined});e.target.reset();await renderSocialCommerce();notify(tx('Demande créée en brouillon. Une prévision doit encore être acceptée humainement.','Request created as draft. A prediction still requires human acceptance.'));});});
  el('socialDealForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createDeal({title:value('socialDealTitle'),dealType:value('socialDealType'),publicUnitPrice:number('socialDealPrice'),currency:'XAF',quantity:number('socialDealQuantity'),availability:value('socialDealAvailability'),publicConditions:value('socialDealConditions'),expiresAt:localIso('socialDealExpires'),privateSupplierPrice:value('socialDealSupplierPrice')?number('socialDealSupplierPrice'):undefined,privateMinimum:value('socialDealPrivateMinimum')?number('socialDealPrivateMinimum'):undefined,commission:value('socialDealCommission')?number('socialDealCommission'):undefined,priceTiers:parseTiers(value('socialDealTiers'))});e.target.reset();await renderSocialCommerce();notify(tx('Deal créé en brouillon : les conditions publiques sont séparées des termes privés.','Deal created as draft: public conditions are separate from private terms.'));});});
  el('socialLiveForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{await app.createLiveMarket({title:value('socialLiveTitle'),theme:value('socialLiveTheme'),scheduledAt:localIso('socialLiveScheduled'),mode:value('socialLiveMode'),communityHubId:value('socialLiveHub')||undefined,providerRef:value('socialLiveProvider')||undefined,pinnedDealId:value('socialLiveDeal')||undefined});e.target.reset();await renderSocialCommerce();notify(tx('Session Live créée sans faux compteur ni fausse urgence.','Live session created without fake counter or fake urgency.'));});});

  el('historicalImportForm')?.addEventListener('submit',e=>{e.preventDefault();void run(async()=>{const file=el('historicalImportFile').files?.[0];if(!file)throw Error('IMPORT_FILE_REQUIRED');const text=await file.text();importBatch=await app.previewHistoricalCsv({title:value('historicalImportTitle'),kind:value('historicalImportKind'),text});renderImport();});});
  el('historicalImportApprove')?.addEventListener('click',()=>void run(async()=>{const batch=await app.approveHistoricalImport(importBatch.batch.id);importBatch.batch=batch;el('historicalImportApprove').disabled=true;el('historicalImportApply').disabled=false;renderImport();el('historicalImportApply').disabled=false;}));
  el('historicalImportApply')?.addEventListener('click',()=>void run(async()=>{const batch=await app.applyHistoricalImport(importBatch.batch.id);importBatch.batch=batch;renderImport();el('historicalImportApply').disabled=true;notify(tx('Import appliqué et tracé.','Import applied and traced.'));}));

  window.addEventListener('eco:share-intent',event=>{const intent=event instanceof CustomEvent?event.detail:null;if(!intent||!['market-flash','market-request','market-deal','live-market'].includes(String(intent.kind)))return;focusEcoShareTarget(intent);});

  const refresh=async()=>{refillMembers();if(!app.activeGroup())return;await Promise.all([renderArrears(),renderSavings(),renderCustody(),renderSolidarity(),renderMarket(),renderSmartProcurement(),renderSocialCommerce()]);};
  return{refresh,setLocale:refresh,openMarket:renderMarket};
};
