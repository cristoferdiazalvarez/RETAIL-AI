import {useEffect,useId,useRef,type ReactNode} from 'react';
import {ArrowDownRight,ArrowUpRight,PackageOpen,X} from 'lucide-react';
import type {StoreSummary,T} from './client';
import {categories,translated} from './client';

export function Header({title,subtitle,actions}:{title:string;subtitle:string;actions?:ReactNode}){
  return <header className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="actions">{actions}</div></header>;
}
export function Panel({title,children,extra,className=''}:{title:string;children:ReactNode;extra?:ReactNode;className?:string}){
  return <section className={'panel '+className}><div className="panel-head"><h2>{title}</h2>{extra}</div>{children}</section>;
}
const messages:Record<string,[string,string]>={
  'Invalid credentials':['Correo o contraseña incorrectos.','Incorrect email or password.'],
  'Invalid form data':['Revisa los datos del formulario.','Check the form details.'],
  'SKU already exists':['Ese SKU ya está en uso.','This SKU is already in use.'],
  'Insufficient stock':['No hay existencias suficientes.','There is not enough stock.'],
  'Insufficient permissions':['Tu rol no permite esta operación.','Your role cannot perform this action.'],
  'Session expired':['Tu sesión ha caducado. Vuelve a entrar.','Your session expired. Sign in again.'],
  'Workspace expired':['Este espacio ha caducado. Abre otra sesión.','This workspace expired. Start a new session.'],
  'Session required':['Inicia sesión para continuar.','Sign in to continue.'],
  'Invalid date range':['Revisa el intervalo de fechas.','Check the date range.'],
  'Sale already returned':['Esta venta ya se devolvió.','This sale was already returned.'],
  'Product unavailable':['Este producto ya no está disponible.','This product is no longer available.'],
  'Existing sizes and colors must be retained for stock and returns':['Conserva las tallas y colores existentes para registrar ajustes y devoluciones.','Keep existing sizes and colours for stock adjustments and returns.'],
  'Demo capacity reached. Try again later.':['Se alcanzó el límite de sesiones. Vuelve a intentarlo más tarde.','The demo reached its session limit. Try again later.'],
  'Rate limit':['Demasiadas solicitudes. Espera un momento y vuelve a intentarlo.','Too many requests. Wait a moment and try again.'],
  'Retail API unavailable':['El servicio está iniciando o no responde. Vuelve a intentarlo en unos segundos.','The service is starting or is unavailable. Try again in a few seconds.'],
  'Unexpected server error':['No se pudo completar la operación.','The operation could not be completed.']
};

export function Feedback({t,error,loading,empty}:{t:T;error?:string;loading?:boolean;empty?:boolean}){
  if(error) return <p className="feedback error" role="alert">{messages[error]?t(...messages[error]):error}</p>;
  if(loading) return <p className="feedback" role="status">{t('Cargando datos…','Loading data…')}</p>;
  if(empty) return <div className="empty"><PackageOpen size={24}/>{t('Sin resultados','No results')}</div>;
  return null;
}
export function Field({label,children}:{label:string;children:ReactNode}){return <label className="field"><span>{label}</span>{children}</label>;}
export function Select({value,onChange,label,options,placeholder}:{value:string;onChange:(value:string)=>void;label:string;options:{value:string;label:string}[];placeholder?:string}){
  return <Field label={label}><select value={value} onChange={event=>onChange(event.target.value)}>{placeholder!==undefined&&<option value="">{placeholder}</option>}{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
}
export function StoreSelect({t,stores,value,onChange,required=false}:{t:T;stores:StoreSummary[];value:string;onChange:(v:string)=>void;required?:boolean}){
  return <Select label={t('Establecimiento','Store')} value={value} onChange={onChange} placeholder={required?undefined:t('Todas las tiendas','All stores')} options={stores.map(s=>({value:s.id,label:s.name}))}/>;
}
export function Category({t,value,onChange,all=true}:{t:T;value:string;onChange:(v:string)=>void;all?:boolean}){
  return <Select label={t('Categoría','Category')} value={value} onChange={onChange} placeholder={all?t('Todas','All'):undefined} options={categories.map(c=>({value:c,label:translated(t,c)}))}/>;
}
export function Dialog({t,title,close,children}:{t:T;title:string;close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return ()=>dialog?.close();},[]);
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event=>{event.preventDefault();close();}}><div className="dialog-head"><h2 id={titleId}>{title}</h2><button className="icon-btn" aria-label={t('Cerrar','Close')} onClick={close}><X size={20}/></button></div>{children}</dialog>;
}
export function Stat({title,value,delta,icon}:{title:string;value:string;delta?:number;icon:ReactNode}){
  return <article className="stat"><div className="stat-title">{title}<span>{icon}</span></div><strong>{value}</strong>{delta!==undefined&&<small className={delta<0?'negative':'positive'}>{delta<0?<ArrowDownRight size={14}/>:<ArrowUpRight size={14}/>} {delta>0?'+':''}{delta.toFixed(1)}%</small>}</article>;
}
