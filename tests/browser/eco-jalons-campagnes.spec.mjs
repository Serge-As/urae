import {test,expect} from '@playwright/test';
import {setup} from './eight-lots-fixture.mjs';

test('Vente numérique avec ventilation, stock du site et bon personnel',async({page,browser})=>{
  test.setTimeout(170000);
  const {secondContext}=await setup(page,browser,{requireLive:false});
  try{
    await page.locator('#mainNav [data-view=ecosystem]').first().click();
    await page.locator('#view-ecosystem [data-anchor=marketEnginePanel]').first().click();
    await page.locator('#ecoSiteSales > summary').click();
    const editor=page.locator('#ecoPromoEditor');
    await editor.locator('summary').first().click();
    for(const [name,value] of Object.entries({campaign:'BON-2027',product:'Panier familial',unit:'lot',price:10000,discount:20,cost:7400,margin:600,budget:20000,city:'Kribi',point:'Port',qty:10}))
      await editor.locator('[name='+name+']').first().fill(String(value));
    await editor.getByRole('button',{name:'Vérifier les montants'}).click();
    await expect(editor.locator('.promo-preview')).toContainText(/8\s*500/);
    await editor.getByRole('button',{name:'Publier dans la vitrine du groupe'}).click();
    const row=page.locator('#ecoSalesBody .promo-catalog').getByText(/Panier familial/);
    await expect(row).toBeVisible({timeout:18000});
    await page.getByRole('button',{name:'Réserver sans paiement',exact:true}).click();
    const ticket=page.locator('#ecoSalesBody .promo-voucher');
    await expect(ticket.first()).toContainText('Kribi');
    const code=await ticket.first().locator('code').innerText();
    expect(code.length).toBeGreaterThan(4);
    await page.getByRole('button',{name:'Actualiser les sites et les bons'}).click();
    await expect(ticket).toHaveCount(1);
    await expect(ticket.locator('code')).toHaveText(code);
    await expect(page.locator('#ecoSalesBody .promo-catalog')).toContainText('9 disponibles');
  }finally{await secondContext.close()}
});
