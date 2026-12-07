import {expect,request,test} from '@playwright/test';
import type {Answer,CatalogProduct,Dashboard,Forecast,Outfit} from '../src/client';

const writeHeaders={'X-Retail-Request':'1'};
const product={name:'Contrato de aislamiento',sku:'QA-ISOLATION',category:'Camisas',collection:'QA',description:'',image:'',sizes:['M'],colors:['Negro'],price:12000,cost:3000,minimum:2,supplier:'Demo',active:true};

test('isolates public sessions and reconciles shopper, forecasts and assistant against the API',async({},info)=>{
  test.skip(info.project.name!=='chromium','The API contract is independent of viewport.');
  const baseURL=info.project.use.baseURL;
  const [first,second]=await Promise.all([request.newContext({baseURL}),request.newContext({baseURL})]);
  try{
    expect((await first.get('/api/catalog')).status()).toBe(401);
    expect((await first.post('/api/demo')).status()).toBe(403);
    expect((await first.post('/api/demo',{headers:{...writeHeaders,Origin:'https://example.test'}})).status()).toBe(403);
    const sessions=await Promise.all([first,second].map(context=>context.post('/api/demo',{headers:writeHeaders,timeout:65000})));
    for(const result of sessions){
      expect(result.ok()).toBeTruthy();
      const cookie=result.headers()['set-cookie'];
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      if(baseURL?.startsWith('https://')) expect(cookie).toMatch(/; Secure(?:;|$)/i);
      expect(await result.json()).toMatchObject({demo:true,role:'demo',mode:'demo'});
    }
    const created=await first.post('/api/products',{headers:writeHeaders,data:product});
    expect(created.status()).toBe(201);
    const {id}=await created.json();
    expect((await second.patch('/api/products/'+id,{headers:writeHeaders,data:product})).status()).toBe(404);
    expect(await (await second.get('/api/catalog?q=QA-ISOLATION')).json()).toMatchObject({total:0});

    const store='1';
    const catalog=await (await first.get('/api/catalog?store=1&size=100&status=active')).json() as {rows:CatalogProduct[]};
    const budget=25000;
    const outfits=await (await first.post('/api/outfits',{headers:writeHeaders,data:{
      store,budget,size:'M',shoe:'39',colors:['Negro'],categories:['Camisas','Calzado'],style:'formal',event:'oficina',season:''
    }})).json() as Outfit[];
    expect(outfits.length).toBeGreaterThan(0);
    for(const outfit of outfits){
      expect(outfit.total).toBeLessThanOrEqual(budget);
      expect(outfit.total).toBe(outfit.lines.reduce((total,line)=>total+line.product.price,0));
      expect(outfit.lines.map(line=>line.product.category)).toEqual(['Camisas','Calzado']);
      for(const line of outfit.lines){
        const p=catalog.rows.find(p=>p.id===line.product.id);
        expect(line.size).toBe(line.product.category==='Calzado'?'39':'M');
        expect(line.product.price).toBe(p?.price);
        expect(p?.variants.find(v=>v.store===store&&v.size===line.size&&v.color===line.color)?.quantity).toBe(line.available);
        expect(line.available).toBeGreaterThan(0);
      }
    }
    const forecasts=await Promise.all([7,15,30].map(async horizon=>
      await (await first.get('/api/forecast?store=1&horizon='+horizon)).json() as Forecast));
    forecasts.forEach((forecast,index)=>{
      expect(forecast.points).toHaveLength([7,15,30][index]);
      expect(forecast.total).toBeCloseTo(forecast.points.reduce((sum,p)=>sum+p.estimate,0));
      expect(forecast.scores[forecast.model]).toBe(Math.min(...Object.values(forecast.scores)));
      expect(forecast.points.every(p=>p.low>=0&&p.high>=p.estimate&&p.estimate>=p.low)).toBeTruthy();
    });
    async function ask(question:string):Promise<Answer>{
      const result=await first.post('/api/assistant',{headers:writeHeaders,data:{question,store}});
      expect(result.ok()).toBeTruthy();
      return result.json();
    }
    const today=new Date().toISOString().slice(0,10);
    const dashboard=await (await first.get('/api/dashboard?store=1&from='+today.slice(0,7)+'-01&to='+today)).json() as Dashboard;
    expect((await ask('How much revenue did we make this month?')).rows[0].value).toBe(dashboard.revenue);
    expect((await ask('¿Qué ventas podemos esperar durante los próximos siete días?')).rows[0].value).toBe(forecasts[0].total);
    expect((await ask('Escribe una canción')).rows).toEqual([]);

    expect((await first.post('/api/logout',{headers:writeHeaders})).status()).toBe(204);
    expect((await first.get('/api/session')).status()).toBe(401);
    expect((await second.get('/api/session')).ok()).toBeTruthy();
  }finally{
    await Promise.all([first.dispose(),second.dispose()]);
  }
});

test('shows cold-start status and supports a manual retry',async({page},info)=>{
  test.skip(info.project.name!=='chromium','The cold-start status is covered once.');
  await page.route('**/api/demo',async route=>{
    await new Promise(resolve=>setTimeout(resolve,3300));
    await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Retail API unavailable'})});
  },{times:1});
  await page.goto('/');
  const enter=page.getByRole('button',{name:'Explorar la demo'});
  await enter.click();
  await expect(page.getByText('El servidor gratuito puede tardar hasta un minuto en iniciar.')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Vuelve a intentarlo');
  await enter.click();
  await expect(page.getByRole('heading',{name:'Panel ejecutivo'})).toBeVisible({timeout:65000});
});
