import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {createApp} from '../server/app';
import {connect,createWorkspace,passwordHash,type Database} from '../server/db';
import type {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
let db:Database,server:Server,base:string;
let a='',b='',employee='';
const product={name:'Camisa de prueba',sku:'TEST-101',category:'Camisas',collection:'Prueba',description:'',image:'',sizes:['M'],colors:['Negro'],price:12000,cost:3000,minimum:2,supplier:'Demo',active:true};
const variant={size:'M',color:'Negro',quantity:2};
let productId='',saleId='';
async function request(path:string,method='GET',session='',body?:unknown){
  return fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json','X-Retail-Request':'1',Cookie:session},body:body===undefined?undefined:JSON.stringify(body)});
}
const cookie=(response:Response)=>response.headers.get('set-cookie')?.split(';')[0]??'';
beforeAll(async()=>{
  db=await connect('memory://');
  const workspace=await createWorkspace(db,false);
  await db.query('INSERT INTO users VALUES($1,$2,$3,$4)',['employee@example.test',passwordHash('a-testing-password'),'employee',workspace]);
  await new Promise<void>((resolve,reject)=>{server=createApp(db).listen(0,'127.0.0.1',error=>error?reject(error):resolve());});
  base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
});
afterAll(async()=>{if(server) await new Promise<void>(r=>server.close(()=>r()));if(db) await db.close();});
describe('API with PostgreSQL',()=>{
  it('authenticates, isolates sessions, checks permissions and verifies writes',async()=>{
    expect((await request('/catalog')).status).toBe(401);
    expect((await request('/login','POST','',{email:'employee@example.test',password:'incorrect'})).status).toBe(401);
    const signed=await request('/login','POST','',{email:'employee@example.test',password:'a-testing-password'});
    expect(signed.headers.get('set-cookie')).toContain('HttpOnly');
    employee=cookie(signed);
    a=cookie(await request('/demo','POST'));b=cookie(await request('/demo','POST'));
    expect(a).toBeTruthy();expect(b).not.toEqual(a);
    expect((await request('/products','POST',employee,product)).status).toBe(403);
    expect((await fetch(base+'/api/demo',{method:'POST'})).status).toBe(403);
    expect((await fetch(base+'/api/session',{headers:{Origin:'https://example.test'}})).status).toBe(403);
  });
  it('creates, validates, searches, edits and isolates products',async()=>{
    expect((await request('/products','POST',a,{...product,price:-5})).status).toBe(400);
    const response=await request('/products','POST',a,product);
    expect(response.status).toBe(201);
    productId=(await response.json()).id;
    expect((await request('/products','POST',a,product)).status).toBe(409);
    expect((await request('/products/'+productId,'PATCH',a,{...product,price:15000})).status).toBe(200);
    expect((await (await request('/catalog?q=TEST-101','GET',a)).json()).rows[0].price).toBe(15000);
    expect((await (await request('/catalog?q=TEST-101','GET',b)).json()).total).toBe(0);
  });
  it('adjusts stock and atomically transfers it between stores',async()=>{
    expect((await request('/movements','POST',a,{...variant,product:productId,store:'1',delta:8})).status).toBe(204);
    expect((await request('/transfers','POST',a,{...variant,product:productId,from:'1',to:'2'})).status).toBe(204);
    expect((await request('/transfers','POST',a,{...variant,product:productId,from:'1',to:'missing'})).status).toBe(404);
    const catalog=await (await request('/catalog?q=TEST-101&store=1','GET',a)).json();
    expect(catalog.rows[0].available).toBe(6);
    expect((await (await request('/catalog?q=TEST-101&store=2','GET',a)).json()).rows[0].available).toBe(2);
  });
  it('registers sales, computes taxes, issues PDF and restores stock once',async()=>{
    const response=await request('/sales','POST',a,{store:'1',discount:10,lines:[{...variant,product:productId}]});
    expect(response.status).toBe(201);
    const s=await response.json();
    saleId=s.id;expect(s.tax).toBe(1890);
    expect((await (await request('/catalog?q=TEST-101&store=1','GET',a)).json()).rows[0].available).toBe(4);
    const pdf=await request('/sales/'+saleId+'/receipt.pdf','GET',a);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect((await pdf.text()).slice(0,4)).toBe('%PDF');
    expect((await request('/sales/'+saleId+'/receipt.pdf','GET',b)).status).toBe(404);
    expect((await request('/sales/'+saleId+'/return','POST',a)).status).toBe(200);
    expect((await request('/sales/'+saleId+'/return','POST',a)).status).toBe(409);
    expect((await (await request('/catalog?q=TEST-101&store=1','GET',a)).json()).rows[0].available).toBe(6);
    expect((await request('/products/'+productId,'DELETE',a)).status).toBe(204);
    expect((await (await request('/catalog?q=TEST-101&status=inactive','GET',a)).json()).total).toBe(1);
  });
  it('serves CSV, alert state, recommendations, forecasts and assistant queries',async()=>{
    const exportResponse=await request('/export/sales.csv','GET',a);
    expect(exportResponse.headers.get('content-type')).toContain('text/csv');
    const [alert]=await (await request('/alerts','GET',a)).json();
    expect((await request('/alerts/read','POST',a,{id:alert.id})).status).toBe(204);
    const alerts=await (await request('/alerts','GET',a)).json();
    expect(alerts.find((r:{id:string})=>r.id===alert.id).read).toBe(true);
    expect((await (await request('/alerts','GET',b)).json()).find((r:{id:string})=>r.id===alert.id).read).toBe(false);
    expect((await (await request('/forecast?horizon=15','GET',a)).json()).points).toHaveLength(15);
    expect((await (await request('/assistant','POST',a,{question:'¿Cuánto facturamos este mes?'})).json()).intent).toBe('month');
    const outfits=await request('/outfits','POST',a,{budget:20000,store:'1',size:'M',shoe:'39',colors:['Negro'],categories:['Camisas','Pantalones'],style:'elegante',event:'oficina',season:'invierno'});
    expect((await outfits.json()).length).toBeGreaterThan(0);
    expect((await request('/logout','POST',employee)).status).toBe(204);
    expect((await request('/session','GET',employee)).status).toBe(401);
  });
});
