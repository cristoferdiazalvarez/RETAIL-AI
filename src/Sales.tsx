import {useState,type FormEvent} from 'react';
import {ArrowDownToLine,Plus,ShoppingBag,X} from 'lucide-react';
import {api,money,params,translated,useApi,type CartLine,type CatalogProduct,type Sale,type Store,type T} from './client';
import {Dialog,Feedback,Field,Header,Panel,Select} from './ui';
import {StoreSelect} from './Analytics';
import type {WorkspaceProps} from './Inventory';
export function Sales({t,stores,revision,refresh,role,cart,setCart,store,setStore}:WorkspaceProps&{cart:CartLine[];setCart:(lines:CartLine[])=>void;store:string;setStore:(value:string)=>void}){
  const [q,setQ]=useState('');
  const [discount,setDiscount]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [receipt,setReceipt]=useState('');
  const [returnId,setReturnId]=useState('');
  const list=useApi<{rows:CatalogProduct[]}>('/catalog?'+params({q,store,status:'active',size:8}),revision);
  const sales=useApi<Sale[]>('/sales',revision);
  const net=cart.reduce((sum,line)=>sum+Math.round(line.price*line.quantity*(100-discount)/100),0);
  const taxRate=stores.find(s=>s.id===store)?.tax??0;
  const tax=Math.round(net*taxRate/100);
  async function submit(){
    setBusy(true);setError('');setReceipt('');
    try{const sale=await api<Sale>('/sales','POST',{store,discount,lines:cart});setReceipt(sale.id);setCart([]);setDiscount(0);refresh();}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  async function returnSale(){
    setBusy(true);setError('');
    try{await api('/sales/'+returnId+'/return','POST');setReturnId('');refresh();}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  function add(line:CartLine){
    const same=(l:CartLine)=>l.product===line.product&&l.size===line.size&&l.color===line.color;
    const existing=cart.find(same);
    setCart(existing?cart.map(l=>same(l)?{...l,quantity:l.quantity+1}:l):[...cart,line]);
  }
  return <><Header title={t('Punto de venta','Point of sale')} subtitle={t('Registra ventas simuladas, emite justificantes y tramita devoluciones.','Record simulated sales, issue receipts and process returns.')} actions={<a className="button" href="/api/export/sales.csv"><ArrowDownToLine size={16}/>CSV</a>}/>
  <div className="filters"><StoreSelect {...{t,stores}} value={store} onChange={value=>{setStore(value);setCart([]);}} required/><Field label={t('Buscar producto','Find a product')}><input value={q} onChange={e=>setQ(e.target.value)} placeholder={t('Nombre o SKU','Name or SKU')}/></Field></div>
  <div className="grid checkout"><Panel title={t('Productos disponibles','Available products')}><Feedback t={t} {...list} empty={!list.data?.rows.length}/><div className="sale-list">{list.data?.rows.map(p=><Variant key={store+p.id} t={t} product={p} cart={cart} add={add}/>)}</div></Panel>
  <Panel title={t('Carrito','Cart')} extra={<ShoppingBag size={18}/>}><Feedback t={t} empty={!cart.length}/><ul className="ranking cart">{cart.map((l,i)=><li key={i}><span>{l.name}<small>{l.quantity} × {money(t,l.price)} · {l.size} / {translated(t,l.color)}</small></span><button className="icon-btn" aria-label={t('Quitar','Remove')+' '+l.name} onClick={()=>setCart(cart.filter((_,index)=>index!==i))}><X size={16}/></button></li>)}</ul>
    <Field label={t('Descuento (%)','Discount (%)')}><input type="number" min={0} max={70} value={discount} onChange={e=>setDiscount(Math.min(70,Math.max(0,Number(e.target.value))))}/></Field>
    <div className="totals"><span>{t('Impuestos','Tax')} ({taxRate}%)</span><b>{money(t,tax)}</b><span>Total</span><strong>{money(t,net+tax)}</strong></div>
    <button className="button primary wide" disabled={!cart.length||busy||!store} onClick={submit}>{t('Registrar venta','Record sale')}</button>
    {receipt&&<a className="button wide" href={'/api/sales/'+receipt+'/receipt.pdf'}>{t('Descargar justificante','Download receipt')}</a>}
    <Feedback {...{t,error}}/>
  </Panel></div>
  <Panel title={t('Historial de ventas','Sales history')}><Feedback t={t} {...sales} empty={!sales.data?.length}/><div className="table-scroll"><table><thead><tr>{[t('Fecha','Date'),t('Tienda','Store'),t('Artículos','Items'),'Total',t('Estado','Status'),t('Acciones','Actions')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
  {sales.data?.map(s=><tr key={s.id}><td>{s.day}</td><td>{stores.find(k=>k.id===s.store)?.city}</td><td>{s.lines.reduce((a,l)=>a+l.quantity,0)}</td><td>{money(t,s.lines.reduce((a,l)=>a+l.revenue,s.tax))}</td><td><span className={'pill '+(s.returned?'warning':'')}>{s.returned?t('Devuelta','Returned'):t('Registrada','Recorded')}</span></td><td className="row-actions"><a className="text-button" href={'/api/sales/'+s.id+'/receipt.pdf'}>PDF</a>{!s.returned&&role!=='employee'&&<button className="text-button" onClick={()=>{setError('');setReturnId(s.id);}}>{t('Devolver','Return')}</button>}</td></tr>)}</tbody></table></div></Panel>
  {returnId&&<Dialog title={t('Devolver venta','Return sale')} close={()=>setReturnId('')}><p>{t('La devolución completa repone todas las unidades en su establecimiento original.','A full return restores all units to their original store.')}</p><Feedback {...{t,error}}/><div className="dialog-actions"><button className="button primary" disabled={busy} onClick={returnSale}>{t('Confirmar devolución','Confirm return')}</button></div></Dialog>}</>;
}
function Variant({t,product:p,cart,add}:{t:T;product:CatalogProduct;cart:CartLine[];add:(line:CartLine)=>void}){
  const [size,setSize]=useState(p.sizes[0]);
  const [color,setColor]=useState(p.colors[0]);
  const quantity=(p.variants.find(v=>v.size===size&&v.color===color)?.quantity??0)-(cart.find(l=>l.product===p.id&&l.size===size&&l.color===color)?.quantity??0);
  return <div className="sale-item"><div><b>{p.name}</b><small>{p.sku} · {money(t,p.price)}</small></div><div className="variant-actions">
    <Select label={t('Talla','Size')} value={size} onChange={setSize} options={p.sizes.map(value=>({value,label:value}))}/>
    <Select label={t('Color','Colour')} value={color} onChange={setColor} options={p.colors.map(value=>({value,label:translated(t,value)}))}/>
    <button className="icon-btn" aria-label={t('Añadir','Add')+' '+p.name} disabled={quantity<=0} onClick={()=>add({product:p.id,size,color,quantity:1,name:p.name,price:p.price})}><Plus size={18}/></button></div></div>;
}
export function Stores({t,stores,role,refresh}:WorkspaceProps){
  const [edit,setEdit]=useState<Store|null>();
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  function open(store:Store|null){setError('');setEdit(store);}
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const data={name:f.get('name'),city:f.get('city'),manager:f.get('manager'),hours:f.get('hours'),goal:Math.round(Number(f.get('goal'))*100),tax:Number(f.get('tax'))};
    setSaving(true);setError('');
    try{await api(edit?'/stores/'+edit.id:'/stores',edit?'PATCH':'POST',data);setEdit(undefined);refresh();}
    catch(error){setError((error as Error).message);}finally{setSaving(false);}
  }
  const allowed=['admin','demo'].includes(role);
  return <><Header title={t('Establecimientos','Stores')} subtitle={t('Compara actividad, existencias y objetivos de cada tienda.','Compare sales, stock and targets across your stores.')} actions={allowed&&<button className="button primary" onClick={()=>open(null)}><Plus size={16}/>{t('Establecimiento','Store')}</button>}/>
  <div className="grid">{stores.map(s=><Panel key={s.id} title={s.name} extra={allowed&&<button className="text-button" onClick={()=>open(s)}>{t('Editar','Edit')}</button>}><dl className="store-details"><dt>{t('Responsable','Manager')}</dt><dd>{s.manager}</dd><dt>{t('Horario','Opening hours')}</dt><dd>{s.hours}</dd><dt>{t('Existencias','Stock')}</dt><dd>{s.stock}</dd><dt>{t('Impuestos','Tax')}</dt><dd>{s.tax}%</dd><dt>{t('Facturación del mes','Month-to-date revenue')}</dt><dd>{money(t,s.revenue)}</dd><dt>{t('Objetivo mensual','Monthly target')}</dt><dd>{money(t,s.goal)}</dd></dl><progress aria-label={t('Progreso del objetivo','Target progress')} max={s.goal} value={Math.min(s.revenue,s.goal)}/></Panel>)}</div>
  {edit!==undefined&&<Dialog title={edit?t('Editar establecimiento','Edit store'):t('Nuevo establecimiento','New store')} close={()=>setEdit(undefined)}><form className="form-grid" onSubmit={submit}>
    <Field label={t('Nombre','Name')}><input name="name" minLength={2} required defaultValue={edit?.name}/></Field>
    <Field label={t('Ubicación','Location')}><input name="city" minLength={2} required defaultValue={edit?.city}/></Field>
    <Field label={t('Responsable','Manager')}><input name="manager" defaultValue={edit?.manager}/></Field>
    <Field label={t('Horario','Opening hours')}><input name="hours" defaultValue={edit?.hours}/></Field>
    <Field label={t('Objetivo mensual (€)','Monthly target (€)')}><input type="number" name="goal" min=".01" step=".01" required defaultValue={edit?edit.goal/100:30000}/></Field>
    <Field label={t('Impuestos (%)','Tax (%)')}><input type="number" name="tax" min="0" max="100" required defaultValue={edit?.tax??21}/></Field>
    <Feedback {...{t,error}}/><div className="dialog-actions"><button className="button primary" disabled={saving}>{t('Guardar','Save')}</button></div></form></Dialog>}
  </>;
}
