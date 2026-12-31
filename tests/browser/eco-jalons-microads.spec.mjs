import {test,expect} from '@playwright/test';
const target=process.env.ECO_BASE_URL||'http://127.0.0.1:4173';
async function register(page,label){
 await page.goto(target,{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('eco.window.session.v1')),{timeout:45000}).toBeTruthy();
 await page.evaluate(async label=>{
   const create=async(path,body)=>{
     const response=await fetch('/api/v1/'+path,{method:'POST',headers:{'content-type':'application/json','x-eco-window-id':sessionStorage.getItem('eco.window.session.v1')},body:JSON.stringify(body)});
     if(!response.ok)throw Error(path+' '+response.status+' '+(await response.text()).slice(0,150));
     return response.json();
   };
   await create('auth/register',{username:'ads_'+label,password:'Test-Micro-Ads-2026!',displayName:'Ad '+label});
   const p=await create('group-projects',{name:'Ad group '+label,kind:label.startsWith('b')?'association':'rotating_tontine',governanceModel:'founder_managed',memberCount:1,sessions:3,nominalContribution:1000,currency:'XAF'});
   await create('group-projects/'+p.id+'/convert',{});
 },label);
 await page.reload({waitUntil:'domcontentloaded'});
 page.on('dialog',d=>d.accept());
 const nav=page.locator('button[data-anchor="microAdsCenter"]');
 await nav.click({timeout:35000});
 const panel=page.locator('#microAdsCenter');
 await expect(panel.locator('select[name=audience]')).toBeVisible({timeout:20000});
 return panel;
}
async function ad(panel,type){
 const f=panel.locator('form').first();
 await f.locator('[name=audience]').selectOption('ECO');
 await f.locator('[name=type]').selectOption(type);
 await f.locator('[name=category]').fill('Plantains');
 await f.locator('[name=text]').fill('Régime de plantains à livrer');
 await f.locator('[name=locality]').fill('Yaoundé');
 await f.getByRole('button',{name:'Créer le brouillon'}).click();
 const publish=panel.getByRole('button',{name:/Publier · Tout Eco/});
 const confirmed=panel.page().waitForResponse(r=>r.url().endsWith('/publish')&&r.request().method()==='POST',{timeout:25000});
 await publish.click({timeout:20000});
 expect((await confirmed).ok()).toBeTruthy();
 await expect(publish).toHaveCount(0,{timeout:15000});
}
test('Deux auteurs de groupes différents retrouvent une offre Eco et une réponse dans leurs alertes',async({browser,page})=>{
 test.setTimeout(190000);
 const other=await browser.newContext(),buyer=await other.newPage(),stamp=String(Date.now());
 try{
   const sellerUI=await register(page,'s'+stamp);
   await ad(sellerUI,'OFFER');
   await expect(sellerUI).toContainText('Aucune réponse pour ce filtre',{timeout:15000});
   const buyerUI=await register(buyer,'b'+stamp);
   await ad(buyerUI,'SEEK');
   await expect(buyerUI).toContainText('Nouvelle correspondance',{timeout:20000});
   await buyerUI.locator('select[aria-label="Ordre des annonces"]').selectOption('views');
   await buyerUI.getByRole('button',{name:'J’aime'}).click();
   await expect(buyerUI).toContainText('1 avis favorable');
   await buyerUI.locator('article summary').first().click();
   await buyerUI.locator('article textarea').first().fill('Pouvez-vous livrer à Mvan ?');
   await buyerUI.getByRole('button',{name:'Commenter'}).click();
   await expect(buyerUI).toContainText('1 commentaire',{timeout:10000});
   await page.locator('button[data-view="inbox"]').first().click();
   const alert=page.locator('#view-inbox').getByRole('button',{name:/J’ai \/ Je veux.*à lire/});
   await alert.click({timeout:20000});
   await expect(sellerUI).toContainText('Nouvelle réponse',{timeout:12000});
   await sellerUI.locator('article summary').filter({hasText:'Nouvelle réponse'}).click();
   await expect(sellerUI.getByText(/Mvan/)).toBeVisible();
 }finally{await other.close();}
});

test('Entrée, assistance, Eco Relay, préparation et brouillon hors ligne de l’association',async({page,context})=>{
 test.setTimeout(185000);
 await page.goto(target,{waitUntil:'domcontentloaded'});
 await page.locator('[data-eco-intro=tontine]').click();
 await expect(page.locator('#ecoIntroExample')).toContainText('hors frais');
 await page.locator('#ecoAccessHelp summary').click();await page.locator('#ecoAccessCheck').click();
 await expect(page.locator('#ecoAccessResult')).toContainText('Serveur accessible',{timeout:15000});
 const ad=await register(page,'b'+Date.now());
 await page.locator('[data-anchor="ecoGlobalForum"]').first().click();
 await page.locator('#ecoGlobalForum').getByRole('button',{name:/Suivis/}).click();
 await expect(page.locator('#ecoGlobalForum')).toContainText('Vos communautés',{timeout:20000});
 await page.locator('button[data-anchor="ecoRelayPanel"]').click();
 await page.locator('.eco-relay-paths').getByRole('button',{name:'Recevoir'}).click();
 await expect(page.locator('#ecoRelayPanel')).toContainText('Vérifiez le résumé');
 await page.locator('button[data-view="settings"]').first().click();
 await page.locator('#ecoPersonalOffline summary').click();
 await page.locator('#personalOfflineLoad').click();
 await expect(page.locator('#personalOfflineList')).toContainText('copies disponibles',{timeout:45000});
 await page.locator('button[data-anchor="microAdsCenter"]').click();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await context.setOffline(true);
 const form=ad.locator('form').first();
 await form.locator('[name=category]').fill('Plantains');
 await form.locator('[name=text]').fill('Demande pendant la coupure');
 await form.getByRole('button',{name:'Conserver sur cet appareil'}).click();
 await expect(form).toContainText('Brouillon local conservé');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('button[data-anchor="microAdsCenter"]').click({timeout:35000});
 await form.getByRole('button',{name:'Reprendre mon brouillon local'}).click({timeout:25000});
 await expect(form.locator('[name=text]')).toHaveValue('Demande pendant la coupure');
 await context.setOffline(false);
});

test('Les raccourcis du groupe ne décalent pas la destination pendant le clic, sur ordinateur et mobile',async({page})=>{
 test.setTimeout(65000);
 // Same compiled controller and API paths, with deterministic delivery of the delayed rubric response.
 await page.route('**/menu-replay',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
 <style>#mainNav{width:270px;height:230px;overflow:auto;overflow-anchor:none}button{display:block;width:156px;height:43px;flex:none}button[hidden]{display:none}nav.row{display:flex;height:82px!important}</style>
 <select id="activeGroupSelect"><option value="demo">Groupe</option></select>
 <nav id="mainNav">${'<button>Groupe</button>'.repeat(9)}<button class="nav-btn" data-view="tontines">Tontines</button><span></span>
 <button data-view="ecosystem">Communautés</button><button data-module-open="MARKETPLACE.CORE">Marketplace</button>
 ${'<button>Suite</button>'.repeat(6)}</nav><div id="view-operations"><div class="page-head"></div></div>`}));
 await page.route('**/groups/demo/me',route=>route.fulfill({json:{isManager:true}}));
 let release;
 await page.route('**/groups/demo/rubrics',async route=>{await new Promise(resolve=>{release=resolve});await route.fulfill({json:[{name:'Prêts'},{name:'Épargne'},{name:'Assistances'}]})});
 for(const horizontal of [false,true]){
   release=undefined;
   await page.goto(target+'/menu-replay');
   await page.evaluate(async horizontal=>{
     const b=document.querySelector('[data-module-open]');
     document.getElementById('mainNav').classList.toggle('row',horizontal);
     b.onclick=()=>b.setAttribute('data-destination','boutiques');
     (await import('/src/contextual-group-ui.js')).mountContextualGroupUI();
     b.scrollIntoView({inline:'center',block:'center',behavior:'instant'});
   },horizontal);
   await expect.poll(()=>typeof release).toBe('function');
   const book=page.locator('[data-module-open]'),p=await book.boundingBox();
   await page.mouse.move(p.x+p.width/2,p.y+p.height/2);
   await page.mouse.down();release();
   await expect(page.locator('#contextLoansNav')).toBeVisible();
   await page.mouse.up();
   const q=await book.boundingBox();
   expect(Math.abs(p.x-q.x)+Math.abs(p.y-q.y)).toBeLessThan(2);
   await expect(book).toHaveAttribute('data-destination','boutiques');
 }
});
