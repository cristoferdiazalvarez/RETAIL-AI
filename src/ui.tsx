import {useEffect,useRef,type ReactNode} from 'react';
import {ArrowDownRight,ArrowUpRight,PackageOpen,X} from 'lucide-react';
import type {T} from './client';
import {categories,translated} from './client';

export function Header({title,subtitle,actions}:{title:string;subtitle:string;actions?:ReactNode}){
  return <header className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="actions">{actions}</div></header>;
}
export function Panel({title,children,extra,className=''}:{title:string;children:ReactNode;extra?:ReactNode;className?:string}){
  return <section className={'panel '+className}><div className="panel-head"><h2>{title}</h2>{extra}</div>{children}</section>;
}
export function Feedback({t,error,loading,empty}:{t:T;error?:string;loading?:boolean;empty?:boolean}){
  if(error) return <p className="feedback error" role="alert">{t('Error','Error')} · {error}</p>;
  if(loading) return <p className="feedback" role="status">{t('Cargando datos…','Loading data…')}</p>;
  if(empty) return <div className="empty"><PackageOpen size={24}/>{t('Sin resultados','No results')}</div>;
  return null;
}
export function Field({label,children}:{label:string;children:ReactNode}){return <label className="field"><span>{label}</span>{children}</label>;}
export function Select({value,onChange,label,options,placeholder}:{value:string;onChange:(value:string)=>void;label:string;options:{value:string;label:string}[];placeholder?:string}){
  return <Field label={label}><select value={value} onChange={event=>onChange(event.target.value)}>{placeholder!==undefined&&<option value="">{placeholder}</option>}{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
}
export function Category({t,value,onChange,all=true}:{t:T;value:string;onChange:(v:string)=>void;all?:boolean}){
  return <Select label={t('Categoría','Category')} value={value} onChange={onChange} placeholder={all?t('Todas las categorías','All categories'):undefined} options={categories.map(c=>({value:c,label:translated(t,c)}))}/>;
}
export function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return ()=>dialog?.close();},[]);
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={event=>{event.preventDefault();close();}}><div className="dialog-head"><h2 id="modal-title">{title}</h2><button className="icon-btn" aria-label="×" onClick={close}><X size={20}/></button></div>{children}</dialog>;
}
export function Stat({title,value,delta,icon}:{title:string;value:string;delta?:number;icon:ReactNode}){
  return <article className="stat"><div className="stat-title">{title}<span>{icon}</span></div><strong>{value}</strong>{delta!==undefined&&<small className={delta<0?'negative':'positive'}>{delta<0?<ArrowDownRight size={14}/>:<ArrowUpRight size={14}/>} {delta>0?'+':''}{delta.toFixed(1)}%</small>}</article>;
}
