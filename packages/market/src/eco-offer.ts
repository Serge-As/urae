// One unit, in whole CFA francs. Round the two advertised prices first.
// Their difference belongs to Eco, so net + fee always matches what the shopper pays.
export function ecoOffer(reference:number,sellerDiscount:number,currency='XAF'){
  if(currency!=='XAF'||!Number.isSafeInteger(reference)||reference<1||!Number.isInteger(sellerDiscount)||sellerDiscount<=5||sellerDiscount>=100)throw Error('INVALID_ECO_OFFER');
  const price=(points:number)=>Number((BigInt(reference)*BigInt(100-points)+50n)/100n);
  const clientDiscount=sellerDiscount-5;
  const sellerNet=price(sellerDiscount),unitPrice=price(clientDiscount),ecoFee=unitPrice-sellerNet;
  if(sellerNet<1||ecoFee<1||unitPrice>=reference)throw Error('INVALID_ECO_OFFER');
  return {referencePrice:reference,sellerDiscount,clientDiscount,unitPrice,sellerNet,ecoFee};
}
export function orderOffer(data:Record<string,unknown>,unitPrice:number,quantity:number):Record<string,number>{
  if(data.sellerDiscount==null)return {};
  const terms=ecoOffer(Number(data.referencePrice),Number(data.sellerDiscount),String(data.currency));
  if(unitPrice!==terms.unitPrice)throw Error('ECO_OFFER_PRICE_CHANGED');
  if(!Number.isSafeInteger(quantity)||quantity<1||!Number.isSafeInteger(unitPrice*quantity))throw Error('INVALID_ECO_OFFER');
  return {...terms,ecoDue:0,sellerDue:0};
}
export function deliveredOffer(data:Record<string,unknown>,delivered:number,returned:number):Record<string,number>{
  if(data.ecoFee==null)return {};
  const n=delivered-returned;
  if(!Number.isSafeInteger(n)||n<0||n>Number(data.quantity))throw Error('INVALID_ECO_OFFER_QUANTITY');
  return {ecoDue:n*Number(data.ecoFee),sellerDue:n*Number(data.sellerNet)};
}
