import {test,expect} from '@playwright/test';
import {base,api} from './eight-lots-fixture.mjs';

const register=async(page,suffix)=>{
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>sessionStorage.getItem('eco.window.session.v1'));
 await api(page,'/api/v1/auth/register','POST',{username:'pilot_'+suffix,password:'Qualification-pilot-2026!',displayName:'Pilote '+suffix});
};
const members=async(page,id)=>{
 await page.evaluate(id=>localStorage.setItem('tontine.activeGroupId',id),id);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#membersNavBtn').click({timeout:35000});
};
async function start(page,mode,suffix,rotating){
 await register(page,suffix);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('button.nav-btn[data-view=launch]').click({timeout:35000});
 await page.locator('[data-group-path='+mode+']').click();
 const flow=page.locator('#ecoGroupFlow');
 if(rotating)await flow.locator('#flow-kind').selectOption('rotating_tontine');
 await flow.locator('#flow-governance').selectOption('founder_managed');
 for(const [key,value] of Object.entries({name:'Pilote '+suffix,people:'10',amount:'1500',sessions:'10',exercise:'Exercice 2',...rotating?{shares:'12'}:{}}))await flow.locator('#flow-'+key).fill(value);
 await flow.getByText('Vérifier mes choix').click();
 await flow.locator('#flow-confirm').check({timeout:5000});
 await flow.getByText('Créer le groupe maintenant').click();
 await expect(flow).toHaveCount(0,{timeout:30000});
 await expect(page.locator('#activeGroupSelect option:checked')).toContainText('Pilote '+suffix,{timeout:20000});
 return page.locator('#activeGroupSelect').inputValue();
}
test('Express · Tontine Rotative de douze parts sur dix séances',async({page})=>{
 test.setTimeout(150000);
 const id=await start(page,'quick','r'+Date.now(),true);
 const list=await api(page,'/api/v1/groups/'+id+'/rubrics','GET',undefined,id);
 expect(list.find(x=>x.name==='Tontine')?.activityPlan).toMatchObject({shareCount:12,sessions:10});
  await page.locator('#mainNav [data-view=settings]').click();
  const settings=page.locator('#localRecoveryWorkspace');
  await expect(settings.locator('tbody tr')).toHaveCount(0);
  await settings.locator('summary').first().click({timeout:12000});
  await expect.poll(()=>settings.locator('tbody tr').count()).toBeGreaterThan(0);
  await settings.locator('#ecoCapacityRead').click();
  await expect(settings.locator('#ecoCapacity [role=status]')).toContainText('Eco Vault');
  await settings.locator('#ecoCapacityVault').click();
  const vault=page.locator('#ecoVaultPanel');
  await expect(vault).toBeVisible({timeout:12000});
  const before=await api(page,'/api/v1/groups/'+id+'/ledger','GET',undefined,id);
  await page.context().setOffline(true);
  try{
    await vault.locator('input[type=password]').fill('Qualification-local-2026!');
    const file=page.waitForEvent('download',{timeout:18000});
    await vault.getByText('Créer un Eco Vault',{exact:true}).click();
    const saved=await file;
    const chunk=await (await import('node:fs/promises')).readFile(await saved.path());
    const {openEcoVault}=await import('../../.build/packages/offline-sovereign/src/index.js');
    const verified=await openEcoVault('Qualification-local-2026!',chunk.toString('utf8'));
    expect(verified.snapshot.groupId).toBe(id);
    await expect(vault.locator('input[type=password]')).toHaveValue('Qualification-local-2026!');
    await vault.locator('input[type=file]').setInputFiles({name:'copie.ecovault',mimeType:'text/plain',buffer:chunk});
    const fileReadable=await vault.locator('input[type=file]').evaluate(async input=>{
      try{return (await input.files[0].text()).startsWith('ECOVAULT1.')}catch(e){if(e.name!=='NotReadableError')throw e;return false}
    });
    await vault.locator('#ecoVaultVerify').click();
    if(!fileReadable){
      await expect(vault.locator('[role=status]')).toContainText('ne peut pas lire ce fichier');
      await expect(vault.locator('#ecoVaultSealedText')).toBeVisible();
      await vault.locator('#ecoVaultSealedText').fill('incomplet');
      await vault.locator('#ecoVaultVerify').click();
      await expect(vault.locator('[role=status]')).toContainText('Le texte doit commencer');
      await vault.locator('#ecoVaultSealedText').fill(chunk.toString('utf8'));
      await vault.locator('#ecoVaultVerify').click();
    }
    await expect(vault.locator('[role=status]')).toContainText('Groupe actif.',{timeout:12000});
    await expect(vault.locator('[role=status]')).toContainText('Aucune restauration effectuée.');
    if(!fileReadable){
      await vault.getByRole('button',{name:'Revenir au fichier'}).click();
      await expect(vault.locator('#ecoVaultSealedText')).toHaveValue('');
      await page.context().setOffline(false);
      await vault.locator('#ecoVaultVerify').click();
      await expect(vault.locator('[role=status]')).toContainText('Groupe actif.',{timeout:12000});
      await expect(vault.locator('[role=status]')).toContainText('Aucune restauration effectuée.');
    }
  }finally{await page.context().setOffline(false)}
  expect((await api(page,'/api/v1/groups/'+id+'/ledger','GET',undefined,id)).summary).toEqual(before.summary);
});
test('Express · reprise de registre, ouverture, passation consentie',async({page,browser})=>{
 test.setTimeout(190000);
 const stamp=Date.now(),id=await start(page,'resume','a'+stamp,false),p='/api/v1/groups/'+id;
 await page.locator('[data-group-path=roster]').click({timeout:20000});
 const dialog=page.locator('#ecoGroupFlow');
 await dialog.locator('#flow-roster').fill('Aimée Test\nJean Test');
 await dialog.locator('#flow-opening').fill('22500');
 await dialog.locator('#flow-reference').fill('Registre séance 10');
 await dialog.getByText('Comparer au groupe').click();
 await dialog.locator('#flow-verified').check({timeout:8000});
 await dialog.getByText('Enregistrer les lignes vérifiées').click();
 await dialog.getByText('Voir les membres').click({timeout:15000});
 expect((await api(page,p+'/members','GET',undefined,id)).length).toBe(3);
 expect((await api(page,p+'/ledger','GET',undefined,id)).summary.cashBalance).toBe(22500);
 const other=await browser.newContext();
 try{
  const next=await other.newPage();await register(next,'b'+stamp);
  const link=await api(next,'/api/v1/pairing-code','POST',{});
  const joined={membershipId:(await api(page,p+'/members','GET',undefined,id)).find(m=>m.displayName==='Jean Test').id};
  await api(page,p+'/pair-member-code','POST',{membershipId:joined.membershipId,code:link.code},id);
  const meeting=await api(page,p+'/meetings','POST',{title:'Séance pilote',scheduledAt:new Date().toISOString()},id);
  const cats=await api(page,p+'/rubrics','GET',undefined,id),category=cats.find(x=>x.name==='Cotisation');
  await members(next,id);
  await next.setViewportSize({width:390,height:814});
  await next.locator('#membersContent [data-group-path=scenario]').click({timeout:15000});
  const lab=next.locator('#ecoGroupFlow');
  await expect(lab.locator('#flow-who option')).toHaveCount(1);
  await lab.locator('#flow-meeting').selectOption(meeting.id);
  await lab.locator('#flow-category').selectOption(category.id);
  await lab.locator('#flow-amount').fill('3400');
  await other.setOffline(true);
  await lab.getByText('Ajouter à la simulation').click();
  await expect(lab.locator('.scenario-summary')).toContainText(/3\s?400/);
  await lab.getByText('Garder sur cet appareil').click();
  await lab.getByText('Comparer',{exact:true}).click();
  await lab.locator('#flow-keep0').uncheck();
  await expect(lab.locator('.scenario-summary')).not.toContainText(/3\s?400/);
  next.once('dialog',e=>e.accept());
  await lab.getByText('Reprendre',{exact:true}).click();
  await expect(lab.locator('#flow-keep0')).toBeChecked();
  const exportBox=lab.locator('.scenario-export');
  await exportBox.locator('summary').click();
  const [saved]=await Promise.all([next.waitForEvent('download'),exportBox.getByText('Télécharger Word').click()]);
  expect(saved.suggestedFilename()).toMatch(/\.docx$/);
  const doc=await (await import('node:fs/promises')).readFile(await saved.path());
  expect(doc.slice(0,2).toString()).toBe('PK');
  expect(doc.toString()).toContain('word/document.xml');
  expect(doc.toString()).toContain('Pilote b'+stamp);
  expect(doc.toString()).not.toContain('Jean Test');
  expect(doc.toString()).not.toContain('Aimée Test');
  expect(doc.toString()).toMatch(/3\s?400 F CFA/);
  expect(doc.toString()).toContain('Dettes finales');
  const [preview]=await Promise.all([next.waitForEvent('popup'),exportBox.getByText('Aperçu PDF et impression').click()]);
  try{
    await expect(preview.locator('h1')).toHaveText('Simulation individuelle');
    await expect(preview.locator('body')).toContainText('Pilote b'+stamp);
    await expect(preview.locator('body')).not.toContainText('Aimée Test');
    await expect(preview.locator('table')).toContainText(/3\s?400 F CFA/);
    if(browser.browserType().name()==='chromium'){
      const pdf=await preview.pdf({format:'A4'});
      expect(pdf.slice(0,5).toString()).toBe('%PDF-');
    }
  }finally{await preview.close()}
  await other.setOffline(false);
  await lab.getByText('Propositions',{exact:true}).click();
  await exportBox.locator('summary').click();
  const [short]=await Promise.all([next.waitForEvent('download'),exportBox.getByText('Télécharger Word').click()]);
  const letter=await (await import('node:fs/promises')).readFile(await short.path(),'utf8');
  expect(letter).toContain('Total proposé');
  expect(letter).toContain('Pilote b'+stamp);
  expect(letter).not.toContain('Dettes finales');
  expect(letter).not.toContain('Aimée Test');
  await lab.locator('#flow-consent').check({timeout:12000});
  await lab.getByText('Programmer mes rappels',{exact:true}).click();
  await lab.getByText('Garder le scénario et les rappels dans Eco').click();
  await expect(next.locator('#ecoMeetingShortcut')).toContainText('Rappel');
  await lab.getByText('Programmer mes rappels',{exact:true}).click();
  expect(await lab.evaluate(d=>d.scrollWidth-d.clientWidth)).toBeLessThan(3);
  await lab.getByText('Transmettre ma proposition').click();
  await expect(lab.locator('.scenario-bubble')).toContainText('En attente',{timeout:10000});
  await lab.getByRole('button',{name:'Fermer',exact:true}).click();
  await next.setViewportSize({width:1280,height:850});
  await next.locator('#mainNav [data-view=dashboard]').first().click();
  await next.locator('#ecoMeetingShortcut').getByText('Reprendre ma simulation').click({timeout:12000});
  await expect(lab.locator('#flow-keep0')).toBeChecked();
  await lab.getByRole('button',{name:'Fermer',exact:true}).click();
  await members(page,id);
  await page.locator('#membersContent [data-group-path=scenario]').click();
  await dialog.locator('#flow-meeting').selectOption(meeting.id);
  await dialog.getByText('Propositions',{exact:true}).click();
  await dialog.getByText('Examiner et ajuster').click({timeout:10000});
  const envelope=page.locator('#ecoMemberEnvelope');
  await expect(envelope.locator('#ecoEnvelopeTotal')).toHaveValue('3400',{timeout:15000});
  const cost=envelope.getByLabel('Ajouter à Cotisation',{exact:true});
  await expect(cost).toHaveValue('3400');
  await cost.fill('3300');
  await envelope.getByText('Signaler l’examen et préparer').click();
  await expect(envelope).toHaveCount(0,{timeout:16000});
  expect((await api(page,p+'/ledger','GET',undefined,id)).summary.cashBalance).toBe(22500);
  const shared=await api(next,p+'/meetings/'+meeting.id+'/member-plans','GET',undefined,id);
  expect(shared.rows[0].data.action).toBe('REVIEW');
  await page.locator('#membersNavBtn').click();
  await page.locator('[data-group-path=handover]').click();
  await dialog.locator('#flow-from').selectOption({index:1});
  await dialog.locator('#flow-to').selectOption(joined.membershipId);
  await dialog.locator('#flow-decision').fill('PV de renouvellement 4');
  await dialog.locator('#flow-verified').check();
  await dialog.getByText('Soumettre la passation').click();
  await expect(dialog).toContainText('En attente de réponse',{timeout:10000});
  await next.locator('#membersNavBtn').click();
  await next.locator('[data-group-path=handover]').click();
  await expect(next.locator('#ecoGroupFlow')).toContainText('En attente de réponse',{timeout:12000});
  await next.locator('#flow-agree').check({timeout:10000});
  await next.getByText('Accepter la gestion',{exact:true}).click();
  await expect(next.locator('#ecoGroupFlow')).toContainText('Gestion transmise',{timeout:15000});
  expect((await api(next,p+'/members','GET',undefined,id)).find(m=>m.id===joined.membershipId).roles).toContain('manager');
  expect((await api(next,p+'/ledger','GET',undefined,id)).summary.cashBalance).toBe(22500);
 }finally{await other.close()}
});
