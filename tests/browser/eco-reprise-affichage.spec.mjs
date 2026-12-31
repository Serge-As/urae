import {test,expect} from '@playwright/test';
import {currentRelease} from '../release-fixture.mjs';
const url='http://127.0.0.1:4173/';
test.setTimeout(140000);

test('La préparation ne devient disponible qu’après réception du manifeste et redémarre sans réseau',async({page,context})=>{
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const note=page.locator('#authScreen [data-eco-install-state]');
  await expect(note).toContainText('Application disponible hors ligne',{timeout:85000});
  expect(await page.evaluate(async name=>{
    const reg=await navigator.serviceWorker.getRegistration('/');
    const receipt=await caches.match('/__eco_release_ready__',{cacheName:name});
    return Boolean(reg?.active&&navigator.serviceWorker.controller&&(await receipt?.json())?.cache===name);
  },currentRelease.pwaCache)).toBe(true);
  await context.setOffline(true);
  const doc=await page.reload({waitUntil:'domcontentloaded'});expect(doc.fromServiceWorker()).toBe(true);
  await expect(note).toContainText('Application disponible hors ligne',{timeout:20000});
  await page.locator('[data-eco-intro="member"]').click();
  await expect(page.locator('#ecoIntroExample')).toContainText('Eco Relay');
});

test('Un devis reste modifiable après une actualisation, sans transfert de client entre groupes',async({page})=>{
  await page.goto(url);await page.evaluate(async()=>{
    const {renderMarketQuoteBoard}=await import('/src/market-quotes-ui.js');
    const root=document.createElement('section');root.id='isolatedQuotes';document.body.prepend(root);
    const state={scope:'a',manager:true,sent:[],price:500};
    const app={activeGroup:()=>state.scope,currentTenant:()=>1,currentActor:()=>1,createMarketQuote:async v=>{state.sent.push(v);await new Promise(resolve=>{state.received=resolve;});}};
    const render=()=>renderMarketQuoteBoard({root,app,stocks:[{id:'a',title:'Lot',data:{unitPrice:state.price,published:true}}],quotes:[],orders:[],isManager:()=>state.manager,tx:fr=>fr,refresh:render,notify:()=>{},showError:e=>{throw e;}});
    const field=id=>root.querySelector('#'+id);
    const type=(id,value)=>{field(id).value=value;field(id).dispatchEvent(new Event('input',{bubbles:true}));};
    render();type('quoteQuantity','10');type('quoteCustomer','Client test');type('quoteDeliveryTerms','Envoi');type('quoteValidUntil','2030-01-05T14:00');
    window.sampleQuotes={state,render,type,root,field,first:field('quoteCustomer')};
  });
  expect(await page.evaluate(()=>{const {render,field,first}=window.sampleQuotes;render();return [field('quoteCustomer')===first,field('quoteQuantity').value,field('quoteCustomer').value];})).toEqual([true,'10','Client test']);
  expect(await page.evaluate(()=>{const {state,render,field}=window.sampleQuotes;state.price=520;render();return field('quoteStockItem').value;})).toBe('');
  expect(await page.evaluate(()=>{const {state,type,root,render}=window.sampleQuotes;type('quoteStockItem','a');const form=root.querySelector('form');form.requestSubmit();render();form.dispatchEvent(new Event('submit',{cancelable:true}));return [state.sent.length,form.querySelector('button').disabled];})).toEqual([1,true]);
  await page.evaluate(()=>window.sampleQuotes.state.received());
  await expect.poll(()=>page.evaluate(()=>window.sampleQuotes.field('quoteCustomer').value)).toBe('');
  expect(await page.evaluate(()=>{const {state,type,render,field,root}=window.sampleQuotes;type('quoteCustomer','NE PAS TRANSMETTRE');state.scope='b';render();const client=field('quoteCustomer').value;state.manager=false;render();return [client,root.hidden,root.childElementCount];})).toEqual(['',true,0]);
});
