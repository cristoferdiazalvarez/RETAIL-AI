import { z } from 'zod';
import { day, forecast, inventory, metrics, type Data } from './domain';
const intent=z.enum(['profit','stores','restock','slow','discount','month','growth','forecast','unknown']);
export const aiMode=()=>process.env.AI_API_KEY&&process.env.AI_BASE_URL&&process.env.AI_MODEL?'advanced':'demo';
export async function answer(data:Data,question:string,store?:string){
  const query=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const patterns:[z.infer<typeof intent>,RegExp][]=[
    ['forecast',/pronostic|previ|esperar|forecast|predict|proxim|next\s+(?:\d+|seven)\s+days/],
    ['profit',/benefici|profit|margen|margin/],
    ['restock',/repon|reabast|restock|agot|inventory|stock/],
    ['slow',/rotacion|slow|rotation|rendimiento bajo/],
    ['discount',/oferta|descuento|discount|markdown/],
    ['growth',/crece|creci|categor|growth/],
    ['stores',/tienda|store|sucursal/],
    ['month',/mes|month|revenue|factur/]
  ];
  let selected=patterns.find(([,pattern])=>pattern.test(query))?.[0];
  let mode='demo';
  if(aiMode()==='advanced'){
    try{
      const response=await fetch(new URL('chat/completions',process.env.AI_BASE_URL!.replace(/\/?$/,'/')),{
        method:'POST',headers:{Authorization:`Bearer ${process.env.AI_API_KEY}`,'Content-Type':'application/json'},
        body:JSON.stringify({model:process.env.AI_MODEL,max_tokens:50,temperature:0,response_format:{type:'json_object'},messages:[
          {role:'system',content:[
            'Classify the retail question in Spanish or English. Return a JSON object with one field named intent.',
            'Labels: profit = profitable products; stores = best store; restock = replenishment; slow = slow turnover; discount = markdowns;',
            'month = actual net sales already earned this month; growth = category growth; forecast = estimated future sales; unknown = unrelated.',
            'Examples: How much revenue did we make this month? → month. What sales can we expect over the next seven days? → forecast.',
            '¿Qué ventas podemos esperar durante los próximos siete días? → forecast. Write a song → unknown.'
          ].join(' ')},
          {role:'user',content:question}
        ]}),signal:AbortSignal.timeout(4500)
      });
      if(!response.ok) throw new Error('Provider failed');
      const body=z.object({choices:z.array(z.object({message:z.object({content:z.string()})})).min(1)}).parse(await response.json());
      const classified=z.object({intent}).parse(JSON.parse(body.choices[0].message.content)).intent;
      if(!selected||classified===selected){
        selected=classified;
        mode='advanced';
      }
    }catch{ mode='demo'; }
  }
  const month=metrics(data,`${day().slice(0,7)}-01`,day(),store);
  const items=inventory(data,store).filter(p=>p.active);
  switch(selected){
    case 'profit': return {mode,intent:selected,unit:'money',rows:month.profits};
    case 'stores': return {mode,intent:selected,unit:'money',rows:month.stores};
    case 'restock': return {mode,intent:selected,unit:'units',rows:items.filter(p=>p.reorder).sort((a,b)=>b.reorder-a.reorder).slice(0,8).map(p=>({name:p.name,value:p.reorder}))};
    case 'slow': return {mode,intent:selected,unit:'units',rows:items.filter(p=>p.available>0).sort((a,b)=>a.sold-b.sold).slice(0,8).map(p=>({name:p.name,value:p.sold}))};
    case 'discount': return {mode,intent:selected,unit:'percent',rows:items.filter(p=>p.discount).slice(0,8).map(p=>({name:p.name,value:p.discount}))};
    case 'growth': {
      const current=metrics(data,day(-29),day(),store).categories;
      const prior=new Map(metrics(data,day(-59),day(-30),store).categories.map(c=>[c.name,c.value]));
      return {mode,intent:selected,unit:'money',rows:current.map(c=>({...c,value:c.value-(prior.get(c.name)??0)})).sort((a,b)=>b.value-a.value)};
    }
    case 'forecast': return {mode,intent:selected,unit:'money',rows:[{name:'7 días / days',value:forecast(data,7,store).total}]};
    case 'month': return {mode,intent:selected,unit:'money',rows:[{name:day().slice(0,7),value:month.revenue}]};
    default:return {mode,intent:'unknown',unit:'units',rows:[]};
  }
}
