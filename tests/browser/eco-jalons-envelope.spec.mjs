import {test,expect} from '@playwright/test';
import {setup,cell,api,enter} from './eight-lots-fixture.mjs';

test('Répartir depuis les deux feuilles sans mouvement, et refuser une proposition devenue périmée',async({page,browser})=>{
 test.setTimeout(240000);
 const {ids,second,secondContext}=await setup(page,browser,{requireLive:false});
 const {groupId,membershipId,rubricId,meetingId}=ids;
 try{
  const ledger=async()=> (await api(page,'/api/v1/groups/'+groupId+'/ledger','GET',undefined,groupId)).summary.cashBalance;
  const origin=await ledger(),input=cell(page,ids).locator('input.cell-target-input');
  const fromMeeting=page.locator('#meetingMatrix tr[data-membership-id="'+membershipId+'"] [data-envelope="amount"]');
  const d=page.locator('#ecoMemberEnvelope'),amount=d.locator('#ecoEnvelopeTotal'),field=d.getByRole('textbox',{name:/Ajouter à Secours convergence/});
  const prepare=d.getByRole('button',{name:'Préparer les cellules'});
  await fromMeeting.click();await amount.fill('6 000');await field.fill('6500');await expect(prepare).toBeDisabled();
  await field.fill('4500');await expect(d.locator('output')).toContainText(/1\s*500/);
  await d.getByRole('button',{name:'Fermer'}).click();await expect(input).toHaveValue('');expect(await ledger()).toBe(origin);
  await page.locator('#individualSheetsViewBtn').click();
  await page.locator('#individualSheetMember').selectOption(membershipId);
  const line=page.locator('#individualSheetMatrix tr[data-meeting-id="'+meetingId+'"]');
  await line.locator('[data-envelope="state"]').click();await amount.fill('6000');await field.fill('4500');
  await prepare.click();await expect(d).toHaveCount(0);
  const single=line.locator('.matrix-cell-entry[data-rubric-id="'+rubricId+'"] .cell-target-input');
  await expect(single).toHaveValue('4500');await expect(input).toHaveValue('4500');expect(await ledger()).toBe(origin);
  await page.locator('#individualNext').click();await expect(page.locator('#individualSheetMember')).toHaveValue(membershipId);
  await single.fill('');await expect(input).toHaveValue('');
  await page.locator('#individualReturn').click();await expect(fromMeeting).toBeVisible();
  await fromMeeting.click();await amount.fill('6000');await field.fill('4500');
  await enter(second,ids,2500);await expect(cell(second,ids)).toHaveAttribute('data-save-state','CONFIRMED',{timeout:30000});
  await expect(cell(page,ids).locator('.cell-current')).toHaveText(/2\s*500/,{timeout:60000});
  await prepare.click();await expect(d.locator('output')).toContainText('Situation modifiée');
  await expect(input).toHaveValue('');expect(await ledger()).toBe(origin+2500);
 }finally{await secondContext.close();}
});