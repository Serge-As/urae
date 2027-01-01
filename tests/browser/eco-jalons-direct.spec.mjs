import {test,expect} from '@playwright/test';
import {base,api,setup,cell} from './eight-lots-fixture.mjs';

test('Validation en séance vers un second gestionnaire et le seul membre concerné',async({page,browser})=>{
 test.setTimeout(240000);
 const {ids,second,secondContext}=await setup(page,browser);
 const {groupId,meetingId,rubricId}=ids,route='/api/v1/groups/'+groupId;
 const contexts=[secondContext];
 const join=async n=>{
   const invite=await api(page,route+'/join-links','POST',{mode:'AUTO_JOIN'},groupId);
   const c=await browser.newContext();contexts.push(c);const p=await c.newPage();
   await p.goto(base,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>sessionStorage.getItem('eco.window.session.v1'));
   await api(p,'/api/v1/auth/register','POST',{username:'private_'+n+'_'+Date.now(),password:'Synthetic-Member-Only-2027!',displayName:'Participant '+n});
   const {membershipId}=await api(p,'/api/v1/join/redeem','POST',{code:invite.code});
   await p.evaluate(id=>localStorage.setItem('tontine.activeGroupId',id),groupId);
   return {p,membershipId};
 };
 try{
   const {p:target,membershipId}=await join(1),{p:other}=await join(2);
   const point={membershipId,meetingId,rubricId};
   await api(page,route+'/meetings/'+meetingId+'/financial-work/mode','POST',{mode:'REUNION',distribution:'IMMEDIATE'},groupId);
   for(const p of [other,target,second,page]){
     await p.reload({waitUntil:'domcontentloaded'});
     await expect(p.locator('#authScreen')).toBeHidden({timeout:25000});
     await expect(p.locator('#connectivity')).toHaveText(/En ligne · Live$/,{timeout:30000});
     if(p===page||p===second){
       await p.locator('#mainNav [data-view=operations]').first().click();
       await p.locator('#meetingSheetViewBtn').click();
       await expect(cell(p,point)).toBeVisible({timeout:25000});
     }else if(p===target){
       await p.locator('#memberSheetsNavBtn').click({timeout:18000});
       await expect(p.locator('#individualSheetMatrix .matrix-cell-entry[data-membership-id="'+membershipId+'"][data-rubric-id="'+rubricId+'"] .cell-current')).toBeVisible({timeout:16000});
     }
     await p.evaluate(({meetingId,membershipId,rubricId})=>{
       const sel='.matrix-cell-entry[data-meeting-id="'+meetingId+'"][data-membership-id="'+membershipId+'"][data-rubric-id="'+rubricId+'"]';
       const probe=window.__directCheck={events:[],cells:{},sent:[]};
       addEventListener('eco:financial-live-update',e=>{
         const p=e.detail?.payload;
         if(p?.meetingId===meetingId&&p.membershipId===membershipId&&p.rubricId===rubricId)probe.events.push([e.detail.type,p.newAmount,Date.now()]);
       });
       probe.timing={};
       for(const name of ['eco:financial-cell-trace','eco:financial-local-committed','eco:financial-outbox-confirmed']){
         addEventListener(name,e=>{probe.timing[name==='eco:financial-cell-trace'?e.detail.type:name]=Date.now()});
       }
       const spy=new MutationObserver(()=>{
         for(const c of document.querySelectorAll(sel+' .cell-current')){
           const v=Number(c.textContent.replace(/\D/g,''));
           if(v&&c.getClientRects().length&&!probe.cells[v])probe.cells[v]=Date.now();
         }
       });
       spy.observe(document.body,{subtree:true,childList:true,characterData:true});
       document.addEventListener('click',e=>{if(e.target.closest(sel+' .cell-validate'))probe.sent.push(Date.now())},true);
     },point);
   }
   const ledger=async()=> (await api(page,route+'/ledger','GET',undefined,groupId)).summary.cashBalance;
   const initial=await ledger(),sender=cell(page,point);
   await sender.locator('input.cell-target-input').fill('3810');
   await sender.locator('.cell-validate').click();
   const at=await page.evaluate(()=>window.__directCheck.timing.CELL_CLICK_CAPTURE);
   const seen=async p=>p.evaluate(()=>window.__directCheck);
   await Promise.all([target,second].map(p=>p.waitForFunction(()=>window.__directCheck.cells[3810],null,{timeout:8500}).catch(()=>{})));
   const [manager,member,witness]=await Promise.all([second,target,other].map(seen));
   const timings=await page.evaluate(at=>({flow:Object.entries(window.__directCheck.timing).map(([k,t])=>[k,t-at]),requests:performance.getEntriesByType('resource').filter(x=>performance.timeOrigin+x.startTime>at&&x.name.includes('/api/')).map(x=>[new URL(x.name).pathname.split('/').at(-1),Math.round(performance.timeOrigin+x.startTime-at),Math.round(x.duration)]).slice(0,10)}),at);
   console.log('ECO_DIRECT_FLOW',JSON.stringify(timings));
   console.log('ECO_DIRECT_MS',JSON.stringify({manager:manager.cells[3810]-at,member:member.cells[3810]-at,witness:witness.events.length,types:member.events.map(x=>x[0])}));
   expect(witness.events).toEqual([]);
   expect(manager.cells[3810]-at).toBeLessThan(3000);
   expect(member.cells[3810]-at).toBeLessThan(3000);
   await expect.poll(ledger).toBe(initial+3810);
   const history=async p=>(await api(p,route+'/live/events?after=0&limit=100','GET',undefined,groupId)).events.filter(x=>x.payload?.membershipId===membershipId&&x.payload.rubricId===rubricId);
   expect(await history(other)).toEqual([]);
   const own=await history(target);
   expect(own.filter(x=>x.type==='FINANCIAL_CELL_PROJECTION'&&x.payload.newAmount===3810)).toHaveLength(1);
   expect(own.some(x=>x.payload.reason||x.payload.customerRef)).toBe(false);
   expect(own.some(x=>x.type==='MEETING_UPDATE')).toBe(false);
   await target.context().setOffline(true);
   await sender.locator('input.cell-target-input').fill('4050');
   await sender.locator('.cell-validate').click();
   const correction=page.locator('.eco-financial-reason');
   await correction.locator('input').fill('Rectification de ligne en séance',{timeout:12000});
   await correction.locator('button[type=submit]').click();
   await expect.poll(ledger,{timeout:15000}).toBe(initial+4050);
   await target.context().setOffline(false);
   await expect(target.locator('#individualSheetMatrix .matrix-cell-entry[data-membership-id="'+membershipId+'"][data-rubric-id="'+rubricId+'"] .cell-current')).toHaveText(/4\s*050/,{timeout:30000});
   expect((await history(target)).filter(x=>x.type==='FINANCIAL_CELL_PROJECTION'&&x.payload.newAmount===4050)).toHaveLength(1);
   expect(await history(other)).toEqual([]);expect(await ledger()).toBe(initial+4050);
 }finally{await Promise.all(contexts.map(c=>c.close()))}
});
