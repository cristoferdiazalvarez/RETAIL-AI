import { z } from 'zod';

export const categories = ['Abrigos', 'Camisas', 'Pantalones', 'Calzado', 'Accesorios'] as const;
export const productInput = z.object({
  name: z.string().trim().min(2).max(100),
  sku: z.string().trim().min(2).max(40).transform(v => v.toUpperCase()),
  category: z.enum(categories),
  collection: z.string().max(80),
  description: z.string().max(500),
  image: z.union([z.literal(''), z.url({ protocol: /^https$/ })]),
  sizes: z.array(z.string().trim().min(1).max(12)).min(1).max(15),
  colors: z.array(z.string().trim().min(1).max(30)).min(1).max(15),
  price: z.number().int().min(1).max(2000000),
  cost: z.number().int().min(0).max(2000000),
  minimum: z.number().int().min(0).max(10000),
  supplier: z.string().max(100),
  active: z.boolean()
}).refine(p => new Set(p.sizes).size === p.sizes.length && new Set(p.colors).size === p.colors.length);
export type Product = z.infer<typeof productInput> & { id: string };
export const storeInput = z.object({name:z.string().trim().min(2).max(100),city:z.string().trim().min(2).max(100),manager:z.string().max(100),hours:z.string().max(100),goal:z.number().int().positive(),tax:z.number().int().min(0).max(100)});
export type Store = z.infer<typeof storeInput> & { id:string };
export const lineInput = z.object({product:z.string().min(1),size:z.string().min(1),color:z.string().min(1),quantity:z.number().int().min(1).max(100)});
export type Line = z.infer<typeof lineInput> & { name:string; category:Product['category']; revenue:number; cost:number };
export type Sale = { id:string; day:string; store:string; discount:number; tax:number; lines:Line[]; returned?:string };
export type Movement = { day:string; store:string; product:string; size:string; color:string; delta:number; reason:string };
export type Data = {products:Product[]; stores:Store[]; stock:Record<string,number>; sales:Sale[]; movements:Movement[]; read:string[]; audit:{day:string; action:string; actor:string}[]};
export const key = (store:string, product:string, size:string, color:string) => JSON.stringify([store,product,size,color]);
export const day = (offset=0) => new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
export const sum = (values:number[]) => values.reduce((a,b)=>a+b,0);
export const total = (sale:Sale) => sum(sale.lines.map(l=>l.revenue))+sale.tax;

export function seed():Data {
  const stores = ['Tenerife','Madrid','Barcelona','Valencia'].map((city,i)=>({id:String(i+1),name:`Atelier · ${city}`,city,manager:['A. Vega','M. Luna','C. Soler','N. Vidal'][i],hours:'10:00–21:00',goal:(25+i*5)*100000,tax:i===0?7:21}));
  const labels=[['Gabardina','Chaqueta','Abrigo','Blazer'],['Camisa','Blusa','Top','Polo'],['Pantalón','Vaquero','Bermuda','Chino'],['Bota','Mocasín','Zapatilla','Sandalia'],['Bolso','Cinturón','Pañuelo','Cartera']];
  const products:Product[] = Array.from({length:100},(_,i)=>{
    const c=i%5;
    return {id:String(i+1),name:`${labels[c][Math.floor(i/5)%4]} ${['Studio','Linea','Orbe','Forma','Essence'][Math.floor(i/20)]}`,sku:`RA-${1001+i}`,category:categories[c],collection:i%2?'Studio':'Essentials',image:'',description:'Colección de demostración RETAIL AI',sizes:c===3?['37','38','39','40','41']:c===4?['U']:['XS','S','M','L','XL'],colors:i%2?['Negro','Beige']:['Negro','Piedra'],price:3900+c*1200+i*70,cost:1300+i*40,minimum:4,supplier:'Atelier Demo',active:true};
  });
  const stock:Data['stock']={};
  const movements:Movement[]=[];
  for(const s of stores) for(const p of products) for(const size of p.sizes) for(const color of p.colors){
    const qty=Number(p.id)%19===0?0:(Number(p.id)*13+Number(s.id)*7+size.charCodeAt(0))%19;
    stock[key(s.id,p.id,size,color)]=qty;
    if(qty && size===p.sizes[0] && color===p.colors[0]) movements.push({day:day(-190),store:s.id,product:p.id,size,color,delta:qty,reason:'seed'});
  }
  const sales:Sale[]=[];
  const snapshots=Array.from({length:191},(_,i)=>day(i-190));
  for(let i=0;i<190;i++){
    const weekday=new Date(snapshots[i]).getUTCDay();
    const demand=7+Math.floor(i/22)+(weekday===5||weekday===6?8:0)+Math.floor(3*Math.sin(i/15));
    for(let j=0;j<demand;j++){
      const p=products[(i*17+j*31+j%3*11)%100];
      const s=stores[(i+j*3)%4];
      const revenue=p.price;
      sales.push({id:`D-${i}-${j}`,day:snapshots[i],store:s.id,discount:0,tax:Math.round(revenue*s.tax/100),lines:[{product:p.id,size:p.sizes[i%p.sizes.length],color:p.colors[j%2],quantity:1,name:p.name,category:p.category,revenue,cost:p.cost}]});
    }
  }
  return {products,stores,stock,sales,movements,read:[],audit:[]};
}

export function metrics(data:Data, from:string, to:string, store?:string, category?:string){
  const sales=data.sales.filter(s=>!s.returned&&s.day>=from&&s.day<=to&&(!store||s.store===store))
    .map(s=>({...s,lines:s.lines.filter(l=>!category||l.category===category)})).filter(s=>s.lines.length);
  const lines=sales.flatMap(s=>s.lines);
  const revenue=sum(lines.map(l=>l.revenue));
  const profit=revenue-sum(lines.map(l=>l.cost));
  const group=(pairs:[string,number][])=>Object.entries(pairs.reduce<Record<string,number>>((acc,[name,value])=>{acc[name]=(acc[name]??0)+value;return acc;},{})).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
  const series=group(sales.map(s=>[s.day,sum(s.lines.map(l=>l.revenue))])).sort((a,b)=>a.name.localeCompare(b.name));
  return {revenue,profit,count:sales.length,average:sales.length?revenue/sales.length:0,margin:revenue?profit/revenue*100:0,units:sum(lines.map(l=>l.quantity)),series,
    categories:group(lines.map(l=>[l.category,l.revenue])),
    stores:group(sales.map(s=>[data.stores.find(t=>t.id===s.store)?.name??s.store,sum(s.lines.map(l=>l.revenue))])),
    best:group(lines.map(l=>[l.name,l.quantity])).slice(0,8),
    profits:group(lines.map(l=>[l.name,l.revenue-l.cost])).slice(0,8)};
}

export function inventory(data:Data,store?:string){
  const stores=data.stores.filter(s=>!store||s.id===store);
  const units=new Map<string,number>();
  for (const s of data.sales) if(!s.returned&&s.day>=day(-29)&&(!store||s.store===store)) for(const l of s.lines) units.set(l.product,(units.get(l.product)??0)+l.quantity);
  return data.products.map(p=>{
    const available=sum(stores.flatMap(s=>p.sizes.flatMap(size=>p.colors.map(color=>data.stock[key(s.id,p.id,size,color)]??0))));
    const sold=units.get(p.id)??0;
    const rate=sold/30;
    return {...p,available,sold,daysLeft:rate?Math.ceil(available/rate):null,reorder:Math.max(0,Math.ceil(rate*21-available)),discount:available>10&&sold<=2?15:0};
  });
}

export function forecast(data:Data,horizon:number,store?:string,category?:string){
  const historical=metrics(data,day(-119),day(),store,category).series;
  const byDay=new Map(historical.map(p=>[p.name,p.value]));
  const history=Array.from({length:120},(_,i)=>({name:day(i-119),value:byDay.get(day(i-119))??0}));
  const values=history.map(p=>p.value);
  const models={
    moving:(v:number[])=>sum(v.slice(-14))/Math.min(v.length,14),
    exponential:(v:number[])=>v.reduce((state,value)=>0.22*value+0.78*state)
  };
  const error=(model:(v:number[])=>number)=>sum(values.slice(-28).map((value,i)=>Math.abs(value-model(values.slice(0,values.length-28+i)))))/28;
  const scores={moving:error(models.moving),exponential:error(models.exponential)};
  const model:keyof typeof scores=scores.moving<=scores.exponential?'moving':'exponential';
  const estimate=models[model](values);
  const sigma=Math.sqrt(sum(values.slice(-28).map((v,i)=>(v-models[model](values.slice(0,92+i)))**2))/28);
  return {history,model,scores,total:estimate*horizon, trend:sum(values.slice(-7))-sum(values.slice(-14,-7)),
    anomalies:history.slice(-14).filter(point=>Math.abs(point.value-estimate)>sigma*2),
    points:Array.from({length:horizon},(_,i)=>({name:day(i+1),estimate,low:Math.max(0,estimate-1.96*sigma),high:estimate+1.96*sigma}))};
}

export const preferences=z.object({budget:z.number().int().positive().max(10000000),size:z.string().min(1).max(12),shoe:z.string().min(1).max(12),colors:z.array(z.string()).max(10),categories:z.array(z.enum(categories)).min(1).max(5),store:z.string(),style:z.string().max(80),event:z.string().max(80),season:z.string().max(80)});
export function outfits(data:Data,input:z.infer<typeof preferences>){
  const prompt=`${input.style} ${input.event} ${input.season}`.toLowerCase();
  const score=(p:Product,color:string)=>{
    const preferred=input.colors.includes(color)?10:0;
    const dressy=/formal|office|oficina|boda|wedding|eleg/.test(prompt)&&/blazer|camisa|mocasín|pantalón/i.test(p.name)?6:0;
    const weather=/invierno|winter/.test(prompt)&&/abrigo|bota/i.test(p.name)?5:0;
    const summer=/verano|summer/.test(prompt)&&/sandalia|bermuda|top/i.test(p.name)?5:0;
    return preferred+dressy+weather+summer;
  };
  const groups=[...new Set(input.categories)].map(category=>data.products.filter(p=>p.category===category&&p.active).flatMap(product=>{
    const size=category==='Calzado'?input.shoe:category==='Accesorios'?'U':input.size;
    return product.sizes.includes(size)?product.colors.map(color=>({product,size,color,available:data.stock[key(input.store,product.id,size,color)]??0,score:score(product,color)})).filter(l=>l.available>0):[];
  }).sort((a,b)=>b.score-a.score||a.product.price-b.product.price));
  const minimum=groups.map(g=>Math.min(...g.map(x=>x.product.price)));
  const results:{lines:(typeof groups)[number];total:number}[]=[];
  for(let option=0;option<4;option++){
    let left=input.budget;
    const lines:(typeof groups)[number]=[];
    for(const [i,group] of groups.entries()){
      const candidates=group.filter(x=>x.product.price<=left-sum(minimum.slice(i+1)));
      const item=candidates[option%candidates.length];
      if(!item) break;
      lines.push(item);
      left-=item.product.price;
    }
    if(lines.length===groups.length&&!results.some(r=>JSON.stringify(r.lines)===JSON.stringify(lines))) results.push({lines,total:input.budget-left});
  }
  return results;
}

export function alerts(data:Data){
  const result:{id:string;type:string;name:string;store?:string;value:number;read:boolean}[]=[];
  const push=(id:string,type:string,name:string,value:number,store?:string)=>result.push({id,type,name,value,store,read:data.read.includes(id)});
  for(const s of data.stores){
    for(const p of inventory(data,s.id).filter(p=>p.active)){
      if(p.available<=p.minimum) push(`${s.id}:${p.id}:stock`,p.available?'low':'out',p.name,p.available,s.name);
      if(p.discount) push(`${s.id}:${p.id}:slow`,'slow',p.name,p.available,s.name);
      if(p.reorder) push(`${s.id}:${p.id}:reorder`,'reorder',p.name,p.reorder,s.name);
    }
    const current=metrics(data,day(-6),day(),s.id).revenue;
    const prior=metrics(data,day(-13),day(-7),s.id).revenue;
    if(prior&&Math.abs(current-prior)>prior*0.1) push(`${s.id}:${day()}:trend`,current>prior?'rise':'fall',s.name,(current-prior)/prior*100);
    const month=metrics(data,`${day().slice(0,7)}-01`,day(),s.id).revenue;
    if(month<s.goal*Number(day().slice(-2))/31) push(`${s.id}:${day().slice(0,7)}:goal`,'goal',s.name,s.goal-month);
  }
  return result;
}
