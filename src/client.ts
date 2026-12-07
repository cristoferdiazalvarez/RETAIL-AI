import {useEffect,useState} from 'react';
import type {Data,Product,Store,Sale,Movement,metrics,forecast,alerts,outfits,lineInput} from '../server/domain';
import type {z} from 'zod';
import type {answer} from '../server/assistant';
export type {Data,Product,Store,Sale,Movement};
export type CatalogProduct=Product & {available:number;sold:number;daysLeft:number|null;reorder:number;discount:number;variants:{store:string;size:string;color:string;quantity:number}[]};
export type StoreSummary=Store & {revenue:number;stock:number};
export type Dashboard=ReturnType<typeof metrics>&{prior:ReturnType<typeof metrics>;alerts:ReturnType<typeof alerts>};
export type Forecast=ReturnType<typeof forecast>;
export type Alert=ReturnType<typeof alerts>[number];
export type Outfit=ReturnType<typeof outfits>[number];
export type Answer=Awaited<ReturnType<typeof answer>>;
export type CartLine=z.infer<typeof lineInput>&{name:string;price:number};
export type Session={role:string;demo:boolean;mode:string};
export type T=(es:string,en:string)=>string;
export const categories=['Abrigos','Camisas','Pantalones','Calzado','Accesorios'] as const;
export const translations:Record<string,string>={Abrigos:'Outerwear',Camisas:'Shirts',Pantalones:'Trousers',Calzado:'Footwear',Accesorios:'Accessories',Negro:'Black',Beige:'Beige',Piedra:'Stone'};
export const translated=(t:T,v:string)=>t(v,translations[v]??v);
export const money=(t:T,v:number)=>new Intl.NumberFormat(t('es-ES','en-IE'),{style:'currency',currency:'EUR'}).format(v/100);
export const number=(t:T,v:number)=>new Intl.NumberFormat(t('es-ES','en-IE'),{maximumFractionDigits:1}).format(v);
export const params=(values:Record<string,string|number>)=>new URLSearchParams(Object.entries(values).filter(([,v])=>v!=='').map(([k,v])=>[k,String(v)])).toString();

export async function api<T>(path:string,method='GET',body?:unknown,signal?:AbortSignal):Promise<T>{
  let response:Response;
  try{
    response=await fetch('/api'+path,{method,signal,credentials:'same-origin',headers:method==='GET'?{}:{'Content-Type':'application/json','X-Retail-Request':'1'},body:body===undefined?undefined:JSON.stringify(body)});
  }catch(error){
    if(signal?.aborted) throw error;
    throw new Error('Retail API unavailable');
  }
  if(!response.ok){
    const failure=await response.json().catch(()=>({}));
    if(typeof failure.error==='string') throw new Error(failure.error);
    if(response.status===429) throw new Error('Rate limit');
    throw new Error('Retail API unavailable');
  }
  if(response.status===204) return undefined as T;
  return response.json().catch(()=>{throw new Error('Retail API unavailable');});
}

export function useApi<T>(path:string,revision=0){
  const [data,setData]=useState<T>();
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);
    setError('');
    api<T>(path,'GET',undefined,controller.signal).then(result=>{
      if(!controller.signal.aborted) setData(result);
    }).catch(error=>{
      if(!controller.signal.aborted) setError(error.message);
    }).finally(()=>{
      if(!controller.signal.aborted) setLoading(false);
    });
    return ()=>controller.abort();
  },[path,revision]);
  return {data,error,loading};
}
