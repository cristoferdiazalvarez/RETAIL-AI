import {useState,type FormEvent} from 'react';
import {Bell,Check,CornerDownLeft,Sparkles} from 'lucide-react';
import {api,categories,money,number,translated,useApi,type Alert,type Answer,type CartLine,type Outfit} from './client';
import {Feedback,Field,Header,Panel,Select} from './ui';
import {StoreSelect} from './Analytics';
import type {WorkspaceProps} from './Inventory';

export function Shopper({t,stores,onCart}:WorkspaceProps&{onCart:(store:string,lines:CartLine[])=>void}){
  const [store,setStore]=useState(stores[0]?.id??'');
  const [results,setResults]=useState<Outfit[]>();
  const [resultStore,setResultStore]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const f=new FormData(event.currentTarget);
    const get=(name:string)=>String(f.get(name)??'');
    const choices=f.getAll('categories');
    if(!choices.length){setError(t('Selecciona al menos una categoría.','Choose at least one category.'));return;}
    setError('');setLoading(true);setResults(undefined);
    try{
      const data=await api<Outfit[]>('/outfits','POST',{store,budget:Math.round(Number(get('budget'))*100),size:get('size'),shoe:get('shoe'),event:get('event'),style:get('style'),season:get('season'),colors:f.getAll('colors'),categories:choices});
      setResultStore(store);setResults(data);
    }catch(error){setError((error as Error).message);}finally{setLoading(false);}
  }
  return <><Header title="Personal Shopper" subtitle={t('Combina prendas disponibles según el evento, la talla y el presupuesto.','Create outfits from available items based on event, size and budget.')}/>
  <div className="grid shopper"><Panel title={t('Preferencias','Preferences')}><form className="form-grid" onSubmit={submit}>
    <StoreSelect {...{t,stores}} value={store} onChange={setStore} required/>
    <Field label={t('Presupuesto (€)','Budget (€)')}><input name="budget" required min="1" max="100000" type="number" defaultValue="250"/></Field>
    <Field label={t('Talla','Clothing size')}><select name="size" defaultValue="M">{['XS','S','M','L','XL'].map(s=><option key={s}>{s}</option>)}</select></Field>
    <Field label={t('Talla de calzado','Shoe size')}><select name="shoe" defaultValue="39">{['37','38','39','40','41'].map(s=><option key={s}>{s}</option>)}</select></Field>
    <Field label={t('Estilo','Style')}><input name="style" maxLength={80} placeholder={t('Elegante, casual…','Elegant, casual…')}/></Field>
    <Field label={t('Evento','Event')}><input name="event" maxLength={80} placeholder={t('Oficina, boda…','Office, wedding…')}/></Field>
    <Field label={t('Temporada','Season')}><select name="season"><option value="">{t('Cualquier temporada','Any season')}</option>{['Primavera','Verano','Otoño','Invierno'].map((s,i)=><option value={s} key={s}>{t(s,['Spring','Summer','Autumn','Winter'][i])}</option>)}</select></Field>
    <fieldset><legend>{t('Colores preferidos','Preferred colours')}</legend>{['Negro','Beige','Piedra'].map(c=><label className="check" key={c}><input name="colors" type="checkbox" value={c}/>{translated(t,c)}</label>)}</fieldset>
    <fieldset className="span"><legend>{t('Prendas necesarias','Items to include')}</legend>{categories.map((c,i)=><label className="check" key={c}><input name="categories" type="checkbox" value={c} defaultChecked={i===1||i===2}/>{translated(t,c)}</label>)}</fieldset>
    <button className="button primary span" disabled={loading||!store}><Sparkles size={16}/>{t('Buscar conjuntos','Find outfits')}</button>
  </form></Panel>
  <div><Feedback {...{t,error,loading}} empty={results?.length===0}/>{!results&&!loading&&!error&&<Panel title={t('Conjuntos','Outfits')}><p className="note">{t('Selecciona tus preferencias para consultar las combinaciones disponibles.','Choose your preferences to see available combinations.')}</p></Panel>}
  {results?.map((outfit,i)=><Panel key={i} title={i===0?t('Conjunto recomendado','Recommended outfit'):t('Alternativa','Alternative')+' '+i} extra={<strong>{money(t,outfit.total)}</strong>}>
    <div className="outfit-list">{outfit.lines.map(({product,size,color,available,score})=><article key={product.id}>
      <div className="item-image">{product.image?<img src={product.image} alt={product.name}/>:<span className="catalogue-photo" style={{backgroundPositionX:categories.indexOf(product.category)*25+'%'}} role="img" aria-label={t('Imagen orientativa de categoría','Illustrative category image')}/>}</div>
      <b>{product.name}</b><small>{size} · {translated(t,color)} · {available} {t('en stock','in stock')}</small><span>{money(t,product.price)}</span>
      {score>0&&<small>{t('Coincide con una preferencia','Matches a preference')}</small>}
    </article>)}</div>
    <p className="note">{t('Combina las prendas seleccionadas en tallas disponibles y dentro del presupuesto antes de impuestos.','Combines selected items in available sizes, within budget before tax.')}</p>
    <button className="button" onClick={()=>onCart(resultStore,outfit.lines.map(l=>({product:l.product.id,quantity:1,color:l.color,size:l.size,name:l.product.name,price:l.product.price})))}>{t('Añadir conjunto al carrito','Add outfit to cart')}</button>
  </Panel>)}</div></div></>;
}

const prompts=[
  ['¿Qué productos generan más beneficios?','Which products generate the most profit?'],
  ['¿Qué tienda tiene mejor rendimiento?','Which store performs best?'],
  ['¿Qué prendas necesito reponer?','What needs restocking?'],
  ['¿Qué productos tienen poca rotación?','Which products have slow rotation?'],
  ['¿Qué productos podría poner en oferta?','Which products could I discount?'],
  ['¿Cuánto hemos facturado este mes?','How much revenue did we make this month?'],
  ['¿Qué categorías están creciendo?','Which categories show growth?'],
  ['¿Qué ventas podemos esperar durante los próximos siete días?','What sales can we forecast over the next seven days?']
];
const intents:Record<string,[string,string]>={profit:['Beneficio bruto por producto · mes actual','Gross profit by product · current month'],stores:['Facturación por tienda · mes actual','Revenue by store · current month'],restock:['Unidades de reposición recomendadas','Recommended restock units'],slow:['Unidades vendidas · últimos 30 días','Units sold · last 30 days'],discount:['Descuento sugerido','Suggested markdown'],month:['Facturación neta del mes','Month-to-date net revenue'],growth:['Variación por categoría · últimos 30 días','Change by category · last 30 days'],forecast:['Previsión estadística a 7 días','Statistical 7-day forecast'],unknown:['Elige una pregunta sobre ventas, inventario o previsiones.','Ask a question about sales, inventory or forecasts.']};
export function Assistant({t,stores,mode}:WorkspaceProps&{mode:string}){
  const [store,setStore]=useState('');
  const [question,setQuestion]=useState('');
  const [history,setHistory]=useState<{question:string;answer:Answer}[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  async function ask(input:string){
    if(loading) return;
    setError('');setLoading(true);
    try{
      const answer=await api<Answer>('/assistant','POST',{question:input,store:store||undefined});
      setHistory(h=>[...h,{question:input,answer}]);setQuestion('');
    }catch(error){setError((error as Error).message);}finally{setLoading(false);}
  }
  return <><Header title={t('Asistente empresarial','Business assistant')} subtitle={t('Consulta ventas, existencias y previsiones con datos de tu espacio.','Ask about sales, stock and forecasts using your workspace data.')}/>
  <div className="grid shopper"><Panel title={t('Consultas sugeridas','Suggested questions')}><StoreSelect {...{t,stores}} value={store} onChange={setStore}/><div className="suggestions">{prompts.map(([es,en])=><button key={en} className="button" disabled={loading} onClick={()=>void ask(t(es,en))}>{t(es,en)}</button>)}</div></Panel>
    <Panel title={t('Conversación','Conversation')} extra={<span className="pill">{mode==='advanced'?t('Clasificación IA','AI classification'):t('Motor local','Local engine')}</span>}>
      <div className="conversation" aria-live="polite">{!history.length&&<p className="note">{t('Haz una pregunta o elige una consulta sugerida.','Ask a question or choose a suggested query.')}</p>}
      {history.map(({question,answer},i)=><article key={i}><p className="bubble">{question}</p><div className="answer"><b>{t(...intents[answer.intent])}</b><small>{answer.mode==='advanced'?t('Clasificación IA','AI classification'):t('Motor local','Local engine')}</small>
      <ul className="ranking">{answer.rows.map(row=><li key={row.name}><span>{translated(t,row.name)}</span><b>{answer.unit==='money'?money(t,row.value):number(t,row.value)+(answer.unit==='percent'?'%':'')}</b></li>)}</ul><Feedback t={t} empty={!answer.rows.length&&answer.intent!=='unknown'}/></div></article>)}</div>
      <form className="ask" onSubmit={e=>{e.preventDefault();void ask(question);}}><Field label={t('Tu pregunta','Your question')}><input value={question} onChange={e=>setQuestion(e.target.value)} minLength={3} maxLength={280} required/></Field><button className="button primary" disabled={loading} aria-label={t('Enviar','Send')}><CornerDownLeft size={18}/></button></form>
      <Feedback {...{t,error,loading}}/>
    </Panel></div></>;
}

const alertLabels:Record<string,[string,string]>={low:['Stock bajo','Low stock'],out:['Agotado','Out of stock'],slow:['Baja rotación','Slow turnover'],reorder:['Reposición','Reorder'],rise:['Aumento de ventas','Sales increase'],fall:['Caída de ventas','Sales decrease'],goal:['Desviación del objetivo','Target gap']};
export function Alerts({t,revision,refresh}:WorkspaceProps){
  const {data,error,loading}=useApi<Alert[]>('/alerts',revision);
  const [type,setType]=useState('');
  const [unread,setUnread]=useState(true);
  const [page,setPage]=useState(1);
  const [failure,setFailure]=useState('');
  const [busy,setBusy]=useState('');
  const rows=data?.filter(a=>(!type||a.type===type)&&(!unread||!a.read))??[];
  const pages=Math.max(1,Math.ceil(rows.length/20));
  const shown=Math.min(page,pages);
  async function mark(id:string){
    setBusy(id);setFailure('');
    try{await api('/alerts/read','POST',{id});refresh();}catch(error){setFailure((error as Error).message);}finally{setBusy('');}
  }
  return <><Header title={t('Centro de alertas','Alerts centre')} subtitle={t('Revisa incidencias de stock, cambios en ventas y objetivos.','Review stock issues, sales changes and targets.')}/>
  <div className="filters"><Select label={t('Tipo','Type')} value={type} onChange={v=>{setType(v);setPage(1);}} placeholder={t('Todos','All')} options={Object.entries(alertLabels).map(([v,l])=>({value:v,label:t(...l)}))}/><label className="check"><input type="checkbox" checked={unread} onChange={e=>{setUnread(e.target.checked);setPage(1);}}/>{t('Solo sin leer','Unread only')}</label></div>
  <Panel title={t('Notificaciones','Notifications')} extra={<span className="muted">{rows.length}</span>}><Feedback t={t} error={failure||error} loading={loading} empty={!rows.length}/>
  <ul className="alerts">{rows.slice((shown-1)*20,shown*20).map(a=><li key={a.id}><span className="alert-icon"><Bell size={16}/></span><div><b>{t(...alertLabels[a.type])} · {a.name}</b><small>{a.store&&a.store+' · '}{a.type==='goal'?money(t,a.value):a.type==='rise'||a.type==='fall'?number(t,a.value)+'%':number(t,a.value)+' '+t('unidades','units')}</small></div>{!a.read&&<button className="text-button" disabled={!!busy} onClick={()=>void mark(a.id)}><Check size={16}/>{t('Marcar leída','Mark read')}</button>}</li>)}</ul>
  <div className="pagination"><button className="button" disabled={shown<=1} onClick={()=>setPage(shown-1)}>{t('Anterior','Previous')}</button><span>{shown} / {pages}</span><button className="button" disabled={shown>=pages} onClick={()=>setPage(shown+1)}>{t('Siguiente','Next')}</button></div></Panel></>;
}
