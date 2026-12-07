import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { createWorkspace, passwordValid, type Database } from './db';
import { aiMode, answer } from './assistant';
import { alerts, day, forecast, inventory, key, lineInput, metrics, outfits, preferences, productInput, storeInput, sum, total, type Data, type Sale } from './domain';

type Role='admin'|'director'|'manager'|'employee'|'demo';
type Session={workspace:string;role:Role;actor:string};
class HttpError extends Error{constructor(public status:number,message:string){super(message);}}
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');
const cookie='retail_session';
const date=z.iso.date();
const id=z.string().min(1).max(64);
const abort=(status:number,message:string):never=>{throw new HttpError(status,message);};

export function createApp(db:Database){
  const app=express();
  app.disable('x-powered-by');
  if(process.env.TRUST_PROXY==='1') app.set('trust proxy',1);
  app.use(helmet());
  app.use(express.json({limit:'80kb'}),cookieParser());
  app.get('/api/health',async(_req,res)=>{await db.query('SELECT 1');res.json({ok:true});});
  app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    const origin=req.get('origin');
    const configured=(process.env.APP_ORIGINS??'http://localhost:5173,http://127.0.0.1:5173').split(',');
    if(origin&&!configured.includes(origin)) return res.status(403).json({error:'Origin rejected'});
    if(origin) res.set({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'Content-Type,X-Retail-Request','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS'}).vary('Origin');
    if(req.method==='OPTIONS') return res.sendStatus(204);
    if(!['GET','HEAD'].includes(req.method)&&req.get('X-Retail-Request')!=='1') return res.status(403).json({error:'Request verification failed'});
    next();
  });
  const authLimit=rateLimit({windowMs:15*60000,limit:12,standardHeaders:'draft-8',legacyHeaders:false});
  const options={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/api'};
  async function session(req:Request):Promise<Session>{
    const token=req.cookies[cookie];
    if(typeof token!=='string'||token.length!==64) return abort(401,'Session required');
    const [row]=await db.query<Session>('SELECT workspace,role,actor FROM sessions WHERE token=$1 AND expires>now()',[hash(token)]);
    return row??abort(401,'Session expired');
  }
  async function issue(tx:Database,res:Response,s:Session,hours:number){
    const token=randomBytes(32).toString('hex');
    await tx.query('INSERT INTO sessions VALUES($1,$2,$3,$4,$5)',[hash(token),s.workspace,s.role,s.actor,new Date(Date.now()+hours*3600000)]);
    res.cookie(cookie,token,{...options,maxAge:hours*3600000});
  }
  app.post('/api/demo',authLimit,async(req,res)=>{
    const existing=await session(req).catch(()=>null);
    if(existing) return res.json({role:existing.role,demo:existing.role==='demo',mode:aiMode()});
    const payload=await db.transaction(async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(767222)');
      await tx.query('DELETE FROM sessions WHERE expires<now()');
      await tx.query('DELETE FROM workspaces WHERE expires<now()');
      const [quota]=await tx.query<{count:number}>('SELECT count(*)::int AS count FROM workspaces WHERE demo');
      if(quota.count>=45) return abort(503,'Demo capacity reached. Try again later.');
      const workspace=await createWorkspace(tx,true);
      await issue(tx,res,{workspace,role:'demo',actor:'Demo'},24);
      return {role:'demo',demo:true,mode:aiMode()};
    });
    res.json(payload);
  });
  app.post('/api/login',authLimit,async(req,res)=>{
    const input=z.object({email:z.email().max(254).transform(e=>e.toLowerCase()),password:z.string().min(1).max(200)}).parse(req.body);
    const [user]=await db.query<{workspace:string;role:Role;password:string}>('SELECT workspace,role,password FROM users WHERE email=$1',[input.email]);
    if(!passwordValid(input.password,user?.password)||!user) return abort(401,'Invalid credentials');
    await db.transaction(async tx=>{
      const token=req.cookies[cookie];
      if(typeof token==='string') await tx.query('DELETE FROM sessions WHERE token=$1',[hash(token)]);
      await issue(tx,res,{workspace:user.workspace,role:user.role,actor:input.email},12);
    });
    res.json({role:user.role,demo:false,mode:aiMode()});
  });
  app.post('/api/logout',async(req,res)=>{
    if(typeof req.cookies[cookie]==='string') await db.query('DELETE FROM sessions WHERE token=$1',[hash(req.cookies[cookie])]);
    res.clearCookie(cookie,options).sendStatus(204);
  });
  app.get('/api/session',async(req,res)=>{const s=await session(req);res.json({role:s.role,demo:s.role==='demo',mode:aiMode()});});
  const read=async(req:Request)=>{
    const s=await session(req);
    const [row]=await db.query<{data:Data}>('SELECT data FROM workspaces WHERE id=$1 AND (expires IS NULL OR expires>now())',[s.workspace]);
    return row?.data??abort(401,'Workspace expired');
  };
  async function mutate<T>(req:Request,permissions:Role[],action:string,change:(data:Data)=>T){
    const s=await session(req);
    if(!permissions.includes(s.role)) return abort(403,'Insufficient permissions');
    return db.transaction(async tx=>{
      const [row]=await tx.query<{data:Data}>('SELECT data FROM workspaces WHERE id=$1 AND (expires IS NULL OR expires>now()) FOR UPDATE',[s.workspace]);
      if(!row) return abort(401,'Workspace expired');
      const result=change(row.data);
      row.data.audit.push({day:new Date().toISOString(),action,actor:s.actor});
      await tx.query('UPDATE workspaces SET data=$2 WHERE id=$1',[s.workspace,JSON.stringify(row.data)]);
      return result;
    });
  }
  const admin:Role[]=['admin','demo'];
  const commercial:Role[]=['admin','director','demo'];
  const stockRoles:Role[]=['admin','director','manager','demo'];
  const all:Role[]=['admin','director','manager','employee','demo'];
  const filters=z.object({from:date.optional(),to:date.optional(),store:id.optional(),category:z.string().max(50).optional()});
  app.get('/api/dashboard',async(req,res)=>{
    const {from=day(-29),to=day(),store,category}=filters.parse(req.query);
    if(from>to) return abort(400,'Invalid date range');
    const data=await read(req);
    const length=(Date.parse(to)-Date.parse(from))/86400000+1;
    const shift=(days:number)=>new Date(Date.parse(from)-days*86400000).toISOString().slice(0,10);
    res.json({...metrics(data,from,to,store,category),prior:metrics(data,shift(length),shift(1),store,category),alerts:alerts(data).filter(a=>!store||a.store===data.stores.find(s=>s.id===store)?.name).slice(0,8)});
  });
  app.get('/api/catalog',async(req,res)=>{
    const data=await read(req);
    const query=z.object({q:z.string().max(100).default(''),store:id.optional(),category:z.string().optional(),status:z.enum(['active','inactive']).optional(),sort:z.enum(['name','price','available','sku']).default('name'),page:z.coerce.number().int().min(1).default(1),size:z.coerce.number().int().min(1).max(100).default(12)}).parse(req.query);
    const q=query.q.toLowerCase();
    const rows=inventory(data,query.store)
      .filter(p=>(!query.category||p.category===query.category)&&(!query.status||p.active===(query.status==='active'))&&`${p.name} ${p.sku}`.toLowerCase().includes(q))
      .sort((a,b)=>String(a[query.sort]).localeCompare(String(b[query.sort]),undefined,{numeric:true}));
    const stores=data.stores.filter(s=>!query.store||s.id===query.store);
    const page=rows.slice((query.page-1)*query.size,query.page*query.size).map(p=>({
      ...p,
      variants:stores.flatMap(s=>p.sizes.flatMap(size=>p.colors.map(color=>({
        store:s.id,size,color,quantity:data.stock[key(s.id,p.id,size,color)]??0
      }))))
    }));
    res.json({rows:page,total:rows.length});
  });
  app.post('/api/products',async(req,res)=>{
    const input=productInput.parse(req.body);
    res.status(201).json(await mutate(req,commercial,'product.create',data=>{
      if(data.products.some(p=>p.sku===input.sku)) return abort(409,'SKU already exists');
      const p={...input,id:randomUUID()};data.products.push(p);return p;
    }));
  });
  app.patch('/api/products/:id',async(req,res)=>{
    const input=productInput.parse(req.body);
    res.json(await mutate(req,commercial,'product.update',data=>{
      const p=data.products.find(p=>p.id===req.params.id)??abort(404,'Product missing');
      if(data.products.some(other=>other.id!==p.id&&other.sku===input.sku)) return abort(409,'SKU already exists');
      const removed=p.sizes.some(s=>!input.sizes.includes(s))||p.colors.some(c=>!input.colors.includes(c));
      if(removed) return abort(409,'Existing sizes and colors must be retained for stock and returns');
      return Object.assign(p,input);
    }));
  });
  app.delete('/api/products/:id',async(req,res)=>{
    await mutate(req,commercial,'product.archive',data=>{
      const p=data.products.find(p=>p.id===req.params.id)??abort(404,'Product missing');
      p.active=false;
    });res.sendStatus(204);
  });
  app.get('/api/stores',async(req,res)=>{
    const data=await read(req);
    res.json(data.stores.map(s=>({...s,revenue:metrics(data,`${day().slice(0,7)}-01`,day(),s.id).revenue,stock:sum(inventory(data,s.id).map(p=>p.available))})));
  });
  app.post('/api/stores',async(req,res)=>{
    const input=storeInput.parse(req.body);
    res.status(201).json(await mutate(req,admin,'store.create',data=>{const s={...input,id:randomUUID()};data.stores.push(s);return s;}));
  });
  app.patch('/api/stores/:id',async(req,res)=>{
    const input=storeInput.parse(req.body);
    res.json(await mutate(req,admin,'store.update',data=>Object.assign(data.stores.find(s=>s.id===req.params.id)??abort(404,'Store missing'),input)));
  });
  function move(data:Data,store:string,product:string,size:string,color:string,delta:number,reason:string){
    const item=data.products.find(p=>p.id===product);
    if(!item||!data.stores.some(s=>s.id===store)||!item.sizes.includes(size)||!item.colors.includes(color)) return abort(404,'Variant or store missing');
    const k=key(store,product,size,color);
    const quantity=(data.stock[k]??0)+delta;
    if(quantity<0) return abort(409,'Insufficient stock');
    data.stock[k]=quantity;
    data.movements.push({day:day(),store,product,size,color,delta,reason});
  }
  app.get('/api/movements',async(req,res)=>{
    const data=await read(req);
    const names=new Map(data.products.map(p=>[p.id,p.name]));
    res.json(data.movements.slice(-200).reverse().map(m=>({...m,name:names.get(m.product)})));
  });
  app.post('/api/movements',async(req,res)=>{
    const m=lineInput.omit({quantity:true}).extend({store:id,delta:z.number().int().min(-10000).max(10000).refine(n=>n!==0)}).parse(req.body);
    await mutate(req,stockRoles,'stock.adjust',data=>move(data,m.store,m.product,m.size,m.color,m.delta,'adjustment'));
    res.sendStatus(204);
  });
  app.post('/api/transfers',async(req,res)=>{
    const m=lineInput.extend({from:id,to:id}).refine(m=>m.from!==m.to).parse(req.body);
    await mutate(req,stockRoles,'stock.transfer',data=>{
      move(data,m.from,m.product,m.size,m.color,-m.quantity,'transfer');
      move(data,m.to,m.product,m.size,m.color,m.quantity,'transfer');
    });res.sendStatus(204);
  });
  app.get('/api/sales',async(req,res)=>{
    const data=await read(req);
    res.json(data.sales.slice(-150).reverse());
  });
  app.post('/api/sales',async(req,res)=>{
    const input=z.object({store:id,discount:z.number().int().min(0).max(70),lines:z.array(lineInput).min(1).max(50)}).parse(req.body);
    res.status(201).json(await mutate(req,all,'sale.create',data=>{
      const store=data.stores.find(s=>s.id===input.store)??abort(404,'Store missing');
      const lines=input.lines.map(l=>{
        const product=data.products.find(p=>p.id===l.product&&p.active)??abort(404,'Product unavailable');
        move(data,store.id,product.id,l.size,l.color,-l.quantity,'sale');
        return {...l,name:product.name,category:product.category,cost:product.cost*l.quantity,revenue:Math.round(product.price*l.quantity*(100-input.discount)/100)};
      });
      const sale:Sale={id:randomUUID(),day:day(),store:store.id,lines,discount:input.discount,tax:Math.round(sum(lines.map(l=>l.revenue))*store.tax/100)};
      data.sales.push(sale);
      return sale;
    }));
  });
  app.post('/api/sales/:id/return',async(req,res)=>{
    res.json(await mutate(req,stockRoles,'sale.return',data=>{
      const sale=data.sales.find(s=>s.id===req.params.id)??abort(404,'Sale missing');
      if(sale.returned) return abort(409,'Sale already returned');
      for(const l of sale.lines) move(data,sale.store,l.product,l.size,l.color,l.quantity,'return');
      sale.returned=day();
      return sale;
    }));
  });
  app.get('/api/sales/:id/receipt.pdf',async(req,res)=>{
    const data=await read(req);
    const sale=data.sales.find(s=>s.id===req.params.id)??abort(404,'Sale missing');
    const pdf=new PDFDocument({size:'A5',margin:36});
    res.type('application/pdf').attachment('retail-ai-demo.pdf');pdf.pipe(res);
    pdf.fontSize(22).text('RETAIL AI');
    pdf.fontSize(11).text('Justificante de demostración / Demo receipt').moveDown().text(`${sale.id} · ${sale.day}`);
    pdf.text(data.stores.find(s=>s.id===sale.store)?.name??'').moveDown();
    for(const l of sale.lines) pdf.text(`${l.quantity} × ${l.name} · ${l.size} / ${l.color} · EUR ${(l.revenue/100).toFixed(2)}`);
    pdf.moveDown().text(`Tax EUR ${(sale.tax/100).toFixed(2)}`).text(`Total EUR ${(total(sale)/100).toFixed(2)}`);
    if(sale.returned) pdf.text(`Devuelto / Returned ${sale.returned}`);
    pdf.end();
  });
  function csv(rows:(string|number)[][]){
    return rows.map(row=>row.map(cell=>{
      const raw=String(cell);
      const safe=typeof cell==='string'&&/^[\s]*[=+@-]|^[\t\r\n]/.test(raw)?"'"+raw:raw;
      return '"'+safe.replaceAll('"','""')+'"';
    }).join(',')).join('\r\n');
  }
  app.get('/api/export/:kind.csv',async(req,res)=>{
    const data=await read(req);
    const rows=req.params.kind==='sales'?[['ID','Date','Store','Net EUR','Tax EUR','Total EUR','Returned'],...data.sales.map(s=>[s.id,s.day,s.store,(total(s)-s.tax)/100,s.tax/100,total(s)/100,s.returned??''])]
      :req.params.kind==='inventory'?[['SKU','Name','Category','Price EUR','Stock'],...inventory(data).map(p=>[p.sku,p.name,p.category,p.price/100,p.available])]
      :abort(404,'Unknown export');
    res.attachment(`${req.params.kind}.csv`).type('text/csv').send(csv(rows));
  });
  app.get('/api/forecast',async(req,res)=>{
    const params=filters.extend({horizon:z.enum(['7','15','30']).default('7')}).parse(req.query);
    res.json(forecast(await read(req),Number(params.horizon),params.store,params.category));
  });
  app.get('/api/alerts',async(req,res)=>res.json(alerts(await read(req))));
  app.post('/api/alerts/read',async(req,res)=>{
    const {id:alertId}=z.object({id:z.string().max(150)}).parse(req.body);
    await mutate(req,all,'alert.read',data=>{
      if(!alerts(data).some(a=>a.id===alertId)) return abort(404,'Alert missing');
      if(!data.read.includes(alertId)) data.read.push(alertId);
    });res.sendStatus(204);
  });
  app.post('/api/outfits',async(req,res)=>res.json(outfits(await read(req),preferences.parse(req.body))));
  app.post('/api/assistant',rateLimit({windowMs:60000,limit:8,standardHeaders:'draft-8',legacyHeaders:false}),async(req,res)=>{
    const {question,store}=z.object({question:z.string().trim().min(3).max(280),store:id.optional()}).parse(req.body);
    res.json(await answer(await read(req),question,store));
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'Endpoint missing'}));
  app.use((err:unknown,_req:Request,res:Response,_next:express.NextFunction)=>{
    if(err instanceof HttpError) return res.status(err.status).json({error:err.message});
    if(err instanceof z.ZodError) return res.status(400).json({error:'Invalid form data',issues:err.issues});
    if(err instanceof SyntaxError && 'status' in err) return res.status(400).json({error:'Invalid JSON'});
    console.error(err);
    res.status(500).json({error:'Unexpected server error'});
  });
  return app;
}
