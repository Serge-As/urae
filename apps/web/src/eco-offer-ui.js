import {ecoOffer} from '../../../packages/market/src/eco-offer.js';
export function bindEcoOffer(price,discount,split){
  if(!price||!discount||!split)return;
  const en=document.documentElement.lang.startsWith('en');
  const fmt=n=>Number(n).toLocaleString(en?'en-CM':'fr-CM')+' F';
  const display=()=>{
    discount.setCustomValidity('');
    if(!discount.value){split.textContent=en?'Optional Eco offer. Five percentage points fund Eco.':'Facultatif. Eco conserve cinq points de remise. Sans dates, le prix reste valable tant que l’offre est publiée.';return;}
    try{
      const o=ecoOffer(Number(price.value),Number(discount.value));
      split.textContent=(en?'Customer ':'Client ')+fmt(o.unitPrice)+' (−'+o.clientDiscount+' %) · '+(en?'Seller ':'Vendeur ')+fmt(o.sellerNet)+' · Eco '+fmt(o.ecoFee);
    }catch{
      split.textContent=en?'Check reference price and discount.':'Vérifiez le prix initial et la remise entière de 6 à 99 %.';
      discount.setCustomValidity(split.textContent);
    }
  };
  for(const el of [price,discount])el.addEventListener('input',display);
  price.form?.addEventListener('reset',()=>queueMicrotask(display));
  display();
}
