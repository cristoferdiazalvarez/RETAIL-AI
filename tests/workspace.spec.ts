import {expect,test,type Page} from '@playwright/test';
const stamp=Date.now().toString(36);
async function start(page:Page){
  await page.goto('/');
  await page.getByRole('button',{name:'Explorar la demo'}).click();
  await expect(page.getByRole('heading',{name:'Panel ejecutivo'})).toBeVisible({timeout:65000});
  await expect(page.getByText('Facturación neta',{exact:true})).toBeVisible();
}
async function go(page:Page,label:string){
  const menu=page.getByRole('button',{name:'Abrir menú'});
  if(await menu.isVisible()) await menu.click();
  await page.getByRole('navigation',{name:'Menú principal'}).getByRole('button',{name:label,exact:true}).click();
}
test('checks every workspace section, Spanish, English, theme and responsive layout',async({page},info)=>{
  const failures:string[]=[];
  page.on('pageerror',error=>failures.push(error.message));
  await start(page);
  await page.getByLabel('Categoría').selectOption('Camisas');
  await expect(page.getByRole('heading',{name:'Ventas por categoría'})).toBeVisible();
  await page.getByLabel('Categoría').selectOption('');
  if(process.env.CAPTURE_RETAIL==='1') await page.screenshot({path:info.outputPath('dashboard.png'),animations:'disabled',type:'png'});
  for(const [nav,heading] of [['Inventario','Catálogo'],['Punto de venta','Historial de ventas'],['Establecimientos','Atelier · Tenerife'],['Personal Shopper','Preferencias'],['Asistente empresarial','Consultas sugeridas'],['Predicciones','Histórico y previsión'],['Alertas','Notificaciones']]){
    await go(page,nav);
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(()=>innerWidth));
    if(process.env.CAPTURE_RETAIL==='1') await page.screenshot({path:info.outputPath(nav+'.png'),animations:'disabled'});
  }
  await page.getByRole('button',{name:'Cambiar idioma a inglés'}).click();
  await expect(page.getByRole('heading',{name:'Alerts centre'})).toBeVisible();
  await page.getByRole('button',{name:'Enable dark mode'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.reload();
  await expect(page.getByRole('heading',{name:'Alerts centre'})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  const menu=page.getByRole('button',{name:'Open menu'});
  if(await menu.isVisible()) await menu.click();
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Dashboard',exact:true}).click();
  const chartLabel=page.locator('.recharts-cartesian-axis-tick-value').first();
  await expect(chartLabel).toBeVisible();
  await expect(chartLabel).toHaveCSS('fill','rgb(192, 178, 161)');
  await page.getByRole('button',{name:'Enable light mode'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  expect(failures).toEqual([]);
});

test('completes inventory, checkout, return, shopper, assistant and alerts flows',async({page})=>{
  await start(page);
  await go(page,'Inventario');
  await page.getByRole('button',{name:'Producto',exact:true}).click();
  const product=page.getByRole('dialog',{name:'Nuevo producto'});
  await product.getByLabel('Nombre').fill('Camisa Playwright');
  await product.getByLabel('SKU').fill(stamp);
  await product.getByLabel('Categoría').selectOption('Camisas');
  await product.getByLabel('Precio de venta (€)').fill('60');
  await product.getByRole('button',{name:'Guardar'}).click();
  await expect(product).not.toBeVisible();
  await page.getByPlaceholder('Nombre o SKU').fill(stamp);
  await expect(page.getByText('Camisa Playwright')).toBeVisible();
  await page.getByRole('button',{name:'Existencias',exact:true}).click();
  const movement=page.getByRole('dialog',{name:'Camisa Playwright'});
  await movement.getByLabel('Talla').selectOption('S');
  await movement.getByLabel('Cambio de unidades (+/−)').fill('5');
  await movement.getByRole('button',{name:'Registrar'}).click();
  await expect(movement).not.toBeVisible();
  await go(page,'Punto de venta');
  await expect(page.getByRole('heading',{name:'Punto de venta',exact:true})).toBeVisible();
  await page.getByPlaceholder('Nombre o SKU').fill(stamp);
  await page.getByRole('button',{name:'Añadir Camisa Playwright'}).click();
  await page.getByRole('button',{name:'Registrar venta'}).click();
  await expect(page.getByRole('link',{name:'Descargar justificante'})).toBeVisible();
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Descargar justificante'}).click()]);
  expect(download.suggestedFilename()).toBe('retail-ai-demo.pdf');
  await page.getByRole('button',{name:'Devolver',exact:true}).first().click();
  await page.getByRole('button',{name:'Confirmar devolución'}).click();
  await expect(page.getByText('Devuelta',{exact:true}).first()).toBeVisible();
  await go(page,'Personal Shopper');
  await page.getByRole('button',{name:'Buscar conjuntos'}).click();
  await expect(page.getByRole('heading',{name:'Conjunto recomendado'})).toBeVisible();
  await page.getByRole('button',{name:'Añadir conjunto al carrito'}).first().click();
  await expect(page.getByRole('heading',{name:'Punto de venta'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Registrar venta'})).toBeEnabled();
  await go(page,'Asistente empresarial');
  await page.getByRole('button',{name:'¿Cuánto hemos facturado este mes?'}).click();
  await expect(page.getByText('Facturación neta del mes')).toBeVisible();
  await go(page,'Predicciones');
  await page.getByLabel('Horizonte').selectOption('30');
  await expect(page.getByRole('heading',{name:'Histórico y previsión'})).toBeVisible();
  await go(page,'Alertas');
  const first=page.getByRole('button',{name:'Marcar leída'}).first();
  await expect(first).toBeVisible();
  await first.click();
  await expect(first).toBeEnabled();
});
