import {useState} from 'react';
import {Activity,Banknote,ChartColumn,Percent,ShoppingBag,Tickets} from 'lucide-react';
import {Area,AreaChart,Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis,Legend} from 'recharts';
import {type T,type StoreSummary,type Dashboard as DashboardData,type Forecast as ForecastData,money,number,params,translated,useApi} from './client';
import {Category,Feedback,Field,Header,Panel,Select,Stat} from './ui';

const date=(offset=0)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
export function StoreSelect({t,stores,value,onChange,required=false}:{t:T;stores:StoreSummary[];value:string;onChange:(v:string)=>void;required?:boolean}){
  return <Select label={t('Establecimiento','Store')} value={value} onChange={onChange} placeholder={required?undefined:t('Todos los establecimientos','All stores')} options={stores.map(s=>({value:s.id,label:s.name}))}/>;
}
const dateLabel=(v:string)=>v.slice(5);
export function Dashboard({t,stores,revision,navigate}:{t:T;stores:StoreSummary[];revision:number;navigate:(page:string)=>void}){
  const [from,setFrom]=useState(date(-29));
  const [to,setTo]=useState(date());
  const [store,setStore]=useState('');
  const [category,setCategory]=useState('');
  const {data,error,loading}=useApi<DashboardData>('/dashboard?'+params({from,to,store,category}),revision);
  const items=[
    ['revenue',t('Facturación neta','Net revenue'),<Banknote size={16}/>],
    ['profit',t('Beneficio bruto','Gross profit'),<ChartColumn size={16}/>],
    ['count',t('Transacciones','Transactions'),<Tickets size={16}/>],
    ['average',t('Ticket medio','Average order'),<Activity size={16}/>],
    ['margin',t('Margen bruto','Gross margin'),<Percent size={16}/>],
    ['units',t('Unidades vendidas','Units sold'),<ShoppingBag size={16}/>]
  ] as const;
  const previous=new Map(data?.prior.series.map(p=>[p.name,p.value])??[]);
  const chart=data?.series.map(point=>({...point,previous:previous.get(new Date(Date.parse(point.name)-(Date.parse(to)-Date.parse(from)+86400000)).toISOString().slice(0,10))??0}))??[];
  return <><Header title={t('Panel ejecutivo','Executive dashboard')} subtitle={t('Ventas, rentabilidad e inventario de tu red comercial.','Sales, profitability and inventory across your retail network.')}/>
  <div className="filters"><Field label={t('Desde','From')}><input type="date" value={from} max={to} onChange={e=>e.target.value&&setFrom(e.target.value)}/></Field><Field label={t('Hasta','To')}><input type="date" value={to} min={from} onChange={e=>e.target.value&&setTo(e.target.value)}/></Field><StoreSelect {...{t,stores}} value={store} onChange={setStore}/><Category t={t} value={category} onChange={setCategory}/></div>
  <Feedback {...{t,error,loading}}/>{data&&!error&&<>
  <div className="stats">{items.map(([key,title,icon])=>{const val=data[key],prior=data.prior[key];return <Stat key={key} {...{title,icon}} value={key==='margin'?number(t,val)+'%':key==='units'||key==='count'?number(t,val):money(t,val)} delta={prior?(val-prior)/Math.abs(prior)*100:undefined}/>;})}</div>
  <div className="grid chart-grid"><Panel title={t('Evolución de ventas','Sales over time')}><div className="chart"><ResponsiveContainer><AreaChart data={chart} margin={{top:8,right:12,left:8,bottom:0}}><CartesianGrid vertical={false} stroke="var(--line)"/><XAxis dataKey="name" tickFormatter={dateLabel}/><YAxis tickFormatter={v=>'€'+v/100} width={66}/><Tooltip formatter={v=>money(t,Number(v))}/><Legend/><Area isAnimationActive={false} type="monotone" dataKey="value" name={t('Periodo actual','Current period')} stroke="var(--accent)" fill="var(--chart-fill)" strokeWidth={2}/><Area isAnimationActive={false} type="monotone" dataKey="previous" name={t('Periodo anterior','Previous period')} stroke="var(--muted)" fill="transparent" strokeDasharray="4 4"/></AreaChart></ResponsiveContainer></div></Panel>
  <Panel title={t('Ventas por categoría','Sales by category')}><div className="chart"><ResponsiveContainer><BarChart layout="vertical" data={data.categories.map(c=>({...c,name:translated(t,c.name)}))}><XAxis type="number" hide/><YAxis dataKey="name" type="category" width={86}/><Tooltip formatter={v=>money(t,Number(v))}/><Bar isAnimationActive={false} dataKey="value" name={t('Facturación','Revenue')} fill="var(--accent)" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer></div></Panel></div>
  <div className="grid thirds"><Ranking title={t('Establecimientos','Stores')} rows={data.stores} format={v=>money(t,v)} t={t}/><Ranking title={t('Más vendidos','Best sellers')} rows={data.best} format={v=>number(t,v)} t={t}/><Panel title={t('Prioridades de inventario','Inventory priorities')} extra={<button className="text-button" onClick={()=>navigate('alerts')}>{t('Ver alertas','View alerts')}</button>}><ul className="ranking">{data.alerts.slice(0,5).map(a=><li key={a.id}><span>{a.name}<small>{a.store}</small></span><b>{number(t,a.value)}</b></li>)}</ul><Feedback t={t} empty={!data.alerts.length}/></Panel></div></>}</>;
}
export function Ranking({t,title,rows,format}:{t:T;title:string;rows:{name:string;value:number}[];format:(v:number)=>string}){
  return <Panel title={title}><ul className="ranking">{rows.map((r,i)=><li key={r.name}><span><small className="rank">{String(i+1).padStart(2,'0')}</small> {translated(t,r.name)}</span><b>{format(r.value)}</b></li>)}</ul><Feedback t={t} empty={!rows.length}/></Panel>;
}

export function Predictions({t,stores,revision}:{t:T;stores:StoreSummary[];revision:number}){
  const [horizon,setHorizon]=useState('7');
  const [store,setStore]=useState('');
  const [category,setCategory]=useState('');
  const {data,error,loading}=useApi<ForecastData>('/forecast?'+params({horizon,store,category}),revision);
  const series=[...(data?.history.slice(-45).map(p=>({...p,range:null}))??[]),...(data?.points.map(p=>({...p,range:[p.low,p.high]}))??[])];
  return <><Header title={t('Predicción comercial','Sales forecasts')} subtitle={t('Estimaciones estadísticas de facturación y retropruebas temporales.','Statistical revenue estimates and time-based backtesting.')}/>
  <div className="filters"><Select label={t('Horizonte','Horizon')} value={horizon} onChange={setHorizon} options={['7','15','30'].map(value=>({value,label:value+' '+t('días','days')}))}/><StoreSelect {...{t,stores}} value={store} onChange={setStore}/><Category t={t} value={category} onChange={setCategory}/></div>
  <Feedback {...{t,error,loading}}/>{data&&<><div className="stats"><Stat title={t('Facturación estimada','Estimated revenue')} value={money(t,data.total)} icon={<Banknote size={16}/>}/><Stat title={t('Error absoluto medio','Mean absolute error')} value={money(t,data.scores[data.model])} icon={<Activity size={16}/>}/><Stat title={t('Variación semanal','Weekly change')} value={money(t,data.trend)} icon={<ChartColumn size={16}/>}/></div>
  <Panel title={t('Histórico y previsión','Actuals and forecast')}><div className="chart tall"><ResponsiveContainer><AreaChart data={series}><CartesianGrid vertical={false} stroke="var(--line)"/><XAxis dataKey="name" tickFormatter={dateLabel}/><YAxis tickFormatter={v=>'€'+v/100} width={66}/><Tooltip formatter={v=>Array.isArray(v)?v.map(x=>money(t,Number(x))).join(' – '):money(t,Number(v))}/><Legend/><Area isAnimationActive={false} dataKey="value" name={t('Histórico','Actual')} stroke="var(--accent)" fill="var(--chart-fill)" strokeWidth={2}/><Area isAnimationActive={false} dataKey="range" name={t('Rango orientativo','Indicative range')} stroke="none" fill="var(--chart-fill)"/><Area isAnimationActive={false} dataKey="estimate" name={t('Estimación','Estimate')} stroke="var(--accent)" strokeDasharray="5 4" fill="transparent" strokeWidth={2}/></AreaChart></ResponsiveContainer></div><p className="note">{t('Las estimaciones pueden variar. El rango refleja el error observado en la retroprueba.','Estimates may vary. The range reflects observed backtesting error.')}</p></Panel>
  <div className="grid"><Ranking t={t} title={t('Error por modelo · 28 días','Error by model · 28 days')} rows={[{name:t('Media móvil','Moving average'),value:data.scores.moving},{name:t('Suavizado exponencial','Exponential smoothing'),value:data.scores.exponential}]} format={v=>money(t,v)}/><Ranking t={t} title={t('Anomalías recientes','Recent anomalies')} rows={data.anomalies} format={v=>money(t,v)}/></div></>}</>;
}
