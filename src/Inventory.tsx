import {useState,type FormEvent} from 'react';
import {ArrowDownToLine,ArrowLeftRight,ChevronLeft,ChevronRight,Plus,Search} from 'lucide-react';
import {api,categories,money,number,params,translated,useApi,type CatalogProduct,type Product,type Movement,type StoreSummary,type T} from './client';
import {Category,Dialog,Feedback,Field,Header,Panel,Select} from './ui';
import {StoreSelect} from './Analytics';

export type WorkspaceProps={t:T;stores:StoreSummary[];revision:number;refresh:()=>void;role:string};
type Catalog={rows:CatalogProduct[];total:number};
export function Inventory({t,stores,revision,refresh,role}:WorkspaceProps){
  const [q,setQ]=useState('');
  const [category,setCategory]=useState('');
  const [store,setStore]=useState('');
  const [sort,setSort]=useState('name');
  const [status,setStatus]=useState('');
  const [page,setPage]=useState(1);
  const [editor,setEditor]=useState<Product|null>();
  const [movement,setMovement]=useState<CatalogProduct>();
  const [history,setHistory]=useState(false);
  const {data,error,loading}=useApi<Catalog>('/catalog?'+params({q,category,store,sort,status,page}),revision);
  const canEdit=['admin','director','demo'].includes(role);
  const canStock=role!=='employee';
  const pages=Math.max(1,Math.ceil((data?.total??0)/12));
  const reset=(fn:(v:string)=>void)=>(value:string)=>{fn(value);setPage(1);};
  return <><Header title={t('Inventario','Inventory')} subtitle={t('Controla el catálogo, las existencias y los movimientos por tienda.','Manage the catalogue, stock and movements by store.')} actions={<>
    <button className="button" onClick={()=>setHistory(true)}><ArrowLeftRight size={16}/>{t('Movimientos','Movements')}</button>
    <a className="button" href="/api/export/inventory.csv"><ArrowDownToLine size={16}/>CSV</a>
    {canEdit&&<button className="button primary" onClick={()=>setEditor(null)}><Plus size={16}/>{t('Producto','Product')}</button>}</>}/>
  <div className="filters"><Field label={t('Buscar','Search')}><span className="search"><Search size={16}/><input value={q} placeholder={t('Nombre o SKU','Name or SKU')} onChange={e=>reset(setQ)(e.target.value)}/></span></Field><StoreSelect {...{t,stores}} value={store} onChange={reset(setStore)}/><Category t={t} value={category} onChange={reset(setCategory)}/>
    <Select label={t('Estado','Status')} value={status} onChange={reset(setStatus)} placeholder={t('Todos','All')} options={[{value:'active',label:t('Activo','Active')},{value:'inactive',label:t('Archivado','Archived')}]}/>
    <Select label={t('Orden','Sort')} value={sort} onChange={reset(setSort)} options={[{value:'name',label:t('Nombre','Name')},{value:'sku',label:'SKU'},{value:'price',label:t('Precio','Price')},{value:'available',label:'Stock'}]}/></div>
  <Panel title={t('Catálogo','Catalogue')} extra={<span className="muted">{data?.total??0} {t('productos','products')}</span>}>
    <Feedback {...{t,error,loading}} empty={!data?.rows.length}/>
    {!!data?.rows.length&&<div className="table-scroll"><table><thead><tr>{[t('Producto','Product'),'SKU',t('Categoría','Category'),t('Precio','Price'),t('Margen','Margin'),'Stock',t('Rotación · 30 d','Sales · 30 d'),t('Acciones','Actions')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
    {data.rows.map(p=><tr key={p.id}><td><b>{p.name}</b><small>{p.collection} · {p.active?t('Activo','Active'):t('Archivado','Archived')}</small></td><td>{p.sku}</td><td>{translated(t,p.category)}</td><td>{money(t,p.price)}</td><td>{number(t,(p.price-p.cost)/p.price*100)}%</td><td><span className={'pill '+(p.available<=p.minimum?'warning':'')}>{p.available}</span></td><td>{p.sold}<small>{p.daysLeft===null?'—':p.daysLeft+' '+t('días de stock','days of stock')}{p.reorder>0?' · '+t('Reponer','Reorder')+' '+p.reorder:''}</small></td><td className="row-actions">{canEdit&&<button className="text-button" onClick={()=>setEditor(p)}>{t('Editar','Edit')}</button>}{canStock&&<button className="text-button" onClick={()=>setMovement(p)}>{t('Existencias','Stock')}</button>}</td></tr>)}</tbody></table></div>}
    <div className="pagination"><button aria-label={t('Página anterior','Previous page')} className="icon-btn" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={18}/></button><span>{page} / {pages}</span><button aria-label={t('Página siguiente','Next page')} className="icon-btn" disabled={page>=pages} onClick={()=>setPage(page+1)}><ChevronRight size={18}/></button></div>
  </Panel>
  {editor!==undefined&&<ProductForm t={t} product={editor} close={()=>setEditor(undefined)} saved={()=>{refresh();setEditor(undefined);}}/>}
  {movement&&<MovementForm {...{t,stores}} product={movement} initialStore={store} close={()=>setMovement(undefined)} saved={()=>{refresh();setMovement(undefined);}}/>}
  {history&&<History {...{t,stores,revision}} close={()=>setHistory(false)}/>}</>;
}
function ProductForm({t,product,close,saved}:{t:T;product:Product|null;close:()=>void;saved:()=>void}){
  const [category,setCategory]=useState<string>(product?.category??categories[0]);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const f=new FormData(event.currentTarget);
    const get=(k:string)=>String(f.get(k)??'');
    const list=(k:string)=>get(k).split(',').map(s=>s.trim()).filter(Boolean);
    const data={name:get('name'),sku:get('sku'),description:get('description'),category,collection:get('collection'),image:get('image'),sizes:list('sizes'),colors:list('colors'),price:Math.round(Number(get('price'))*100),cost:Math.round(Number(get('cost'))*100),minimum:Number(get('minimum')),supplier:get('supplier'),active:f.has('active')};
    setSaving(true);setError('');
    try{await api(product?'/products/'+product.id:'/products',product?'PATCH':'POST',data);saved();}
    catch(error){setError((error as Error).message);}finally{setSaving(false);}
  }
  async function archive(){
    if(!product) return;
    setSaving(true);
    try{await api('/products/'+product.id,'DELETE');saved();}
    catch(error){setError((error as Error).message);}finally{setSaving(false);}
  }
  return <Dialog title={product?t('Editar producto','Edit product'):t('Nuevo producto','New product')} close={close}><form className="form-grid" onSubmit={submit}>
    <Field label={t('Nombre','Name')}><input name="name" required minLength={2} defaultValue={product?.name}/></Field><Field label="SKU"><input name="sku" required minLength={2} defaultValue={product?.sku}/></Field>
    <Category t={t} value={category} onChange={setCategory} all={false}/><Field label={t('Colección','Collection')}><input name="collection" defaultValue={product?.collection}/></Field>
    <Field label={t('Tallas separadas por comas','Comma-separated sizes')}><input name="sizes" required defaultValue={product?.sizes.join(', ')??'S, M, L'}/></Field>
    <Field label={t('Colores separados por comas','Comma-separated colours')}><input name="colors" required defaultValue={product?.colors.join(', ')??'Negro, Beige'}/></Field>
    <Field label={t('Precio de venta (€)','Sale price (€)')}><input type="number" name="price" required min=".01" step=".01" defaultValue={product&&product.price/100||''}/></Field>
    <Field label={t('Coste (€)','Cost (€)')}><input type="number" name="cost" required min="0" step=".01" defaultValue={product?product.cost/100:0}/></Field>
    <Field label={t('Stock mínimo','Minimum stock')}><input type="number" name="minimum" required min="0" defaultValue={product?.minimum??4}/></Field>
    <Field label={t('Proveedor','Supplier')}><input name="supplier" defaultValue={product?.supplier}/></Field>
    <Field label={t('URL de imagen HTTPS','HTTPS image URL')}><input type="url" name="image" defaultValue={product?.image}/></Field>
    <Field label={t('Descripción','Description')}><textarea name="description" rows={2} defaultValue={product?.description}/></Field>
    <label className="check"><input type="checkbox" name="active" defaultChecked={product?.active??true}/>{t('Activo','Active')}</label>
    <Feedback {...{t,error}}/><div className="dialog-actions">{product?.active&&<button type="button" className="button" disabled={saving} onClick={archive}>{t('Archivar','Archive')}</button>}<button className="button primary" disabled={saving}>{t('Guardar','Save')}</button></div>
  </form></Dialog>;
}
function MovementForm({t,stores,product,initialStore,close,saved}:{t:T;stores:StoreSummary[];product:CatalogProduct;initialStore:string;close:()=>void;saved:()=>void}){
  const [store,setStore]=useState(initialStore||stores[0]?.id||'');
  const [to,setTo]=useState(stores.find(s=>s.id!==store)?.id??'');
  const [size,setSize]=useState(product.sizes[0]);
  const [color,setColor]=useState(product.colors[0]);
  const [transfer,setTransfer]=useState('adjust');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const quantity=Number(new FormData(e.currentTarget).get('quantity'));
    const item={product:product.id,size,color};
    setBusy(true);setError('');
    try{
      await api(transfer==='transfer'?'/transfers':'/movements','POST',transfer==='transfer'?{...item,from:store,to,quantity}:{...item,store,delta:quantity});
      saved();
    }catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  return <Dialog title={product.name} close={close}><form className="form-grid" onSubmit={submit}>
    <Select label={t('Operación','Operation')} value={transfer} onChange={setTransfer} options={[{value:'adjust',label:t('Ajuste de stock','Stock adjustment')},{value:'transfer',label:t('Transferencia','Transfer')}]}/>
    <StoreSelect {...{t,stores}} value={store} onChange={value=>{setStore(value);if(value===to) setTo(stores.find(s=>s.id!==value)?.id??'');}} required/>
    {transfer==='transfer'&&<Select label={t('Destino','Destination')} value={to} onChange={setTo} options={stores.filter(s=>s.id!==store).map(s=>({value:s.id,label:s.name}))}/>}
    <Select label={t('Talla','Size')} value={size} onChange={setSize} options={product.sizes.map(value=>({value,label:value}))}/>
    <Select label={t('Color','Colour')} value={color} onChange={setColor} options={product.colors.map(value=>({value,label:translated(t,value)}))}/>
    <Field label={transfer==='transfer'?t('Unidades','Units'):t('Cambio de unidades (+/−)','Change in units (+/−)')}><input required name="quantity" type="number" min={transfer==='transfer'?1:-10000} max={transfer==='transfer'?100:10000}/></Field>
    <Feedback {...{t,error}}/><div className="dialog-actions"><button disabled={busy} className="button primary">{t('Registrar','Record')}</button></div></form></Dialog>;
}
function History({t,stores,revision,close}:{t:T;stores:StoreSummary[];revision:number;close:()=>void}){
  const {data,error,loading}=useApi<(Movement&{name?:string})[]>('/movements',revision);
  const reasons:Record<string,string>={seed:t('Carga inicial','Opening stock'),adjustment:t('Ajuste','Adjustment'),transfer:t('Transferencia','Transfer'),sale:t('Venta','Sale'),return:t('Devolución','Return')};
  return <Dialog title={t('Movimientos de inventario','Stock movements')} close={close}><Feedback {...{t,error,loading}} empty={!data?.length}/>
    <div className="table-scroll"><table><thead><tr>{[t('Fecha','Date'),t('Producto','Product'),t('Tienda','Store'),t('Motivo','Reason'),t('Unidades','Units')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data?.map((m,i)=><tr key={i}><td>{m.day}</td><td>{m.name??m.product}<small>{m.size} / {translated(t,m.color)}</small></td><td>{stores.find(s=>s.id===m.store)?.city}</td><td>{reasons[m.reason]??m.reason}</td><td>{m.delta>0?'+':''}{m.delta}</td></tr>)}</tbody></table></div>
  </Dialog>;
}
