// Explicit user choices belong in the new workflow; no financial assertion is relaxed.
export async function settleWorkDialog(page,reason){
  for(let i=0;i<240;i++){
    const dialog=page.locator('.eco-work-dialog');
    if(await dialog.isVisible()){
      const mode=dialog.getByRole('button',{name:'En réunion',exact:true});
      if(await mode.isVisible()){await mode.click();await page.waitForTimeout(40);continue;}
      const review=dialog.getByRole('button',{name:'Valider la synthèse et continuer',exact:true});
      if(await review.isVisible()){await review.click();await page.waitForTimeout(40);continue;}
    }
    const reasonDialog=page.locator('.eco-financial-reason');
    if(await reasonDialog.isVisible()){
      const input=reasonDialog.locator('input');
      if(await input.count())await input.fill(typeof reason==='string'&&reason.trim()?reason.trim():'Correction vérifiée');
      await reasonDialog.locator('button[type="submit"]').click();
      await page.waitForTimeout(40);
      continue;
    }
    if(!await page.locator('.matrix-cell-entry[data-submitting="1"]').count())return;
    await page.waitForTimeout(50);
  }
}
