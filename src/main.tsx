import {Component,lazy,Suspense,useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRight,Bell,ChartNoAxesCombined,ChartSpline,Globe,LayoutDashboard,LogOut,Menu,Moon,PanelLeftClose,PanelLeftOpen,Shirt,ShoppingBag,Sparkles,Store,Sun,Boxes,MessageSquare,GitFork} from 'lucide-react';
import {api,useApi,type CartLine,type Session,type StoreSummary,type T} from './client';
import {Feedback,Field} from './ui';
import './style.css';

const Dashboard=lazy(()=>import('./Analytics').then(module=>({default:module.Dashboard})));
const Predictions=lazy(()=>import('./Analytics').then(module=>({default:module.Predictions})));
const Inventory=lazy(()=>import('./Inventory').then(module=>({default:module.Inventory})));
const Sales=lazy(()=>import('./Sales').then(module=>({default:module.Sales})));
const Stores=lazy(()=>import('./Sales').then(module=>({default:module.Stores})));
const Shopper=lazy(()=>import('./Intelligence').then(module=>({default:module.Shopper})));
const Assistant=lazy(()=>import('./Intelligence').then(module=>({default:module.Assistant})));
const Alerts=lazy(()=>import('./Intelligence').then(module=>({default:module.Alerts})));

const pages=[
  ['dashboard','Panel ejecutivo','Dashboard',LayoutDashboard],
  ['inventory','Inventario','Inventory',Boxes],
  ['sales','Punto de venta','Point of sale',ShoppingBag],
  ['stores','Establecimientos','Stores',Store],
  ['shopper','Personal Shopper','Personal Shopper',Shirt],
  ['assistant','Asistente empresarial','Business assistant',MessageSquare],
  ['forecast','Predicciones','Forecasts',ChartSpline],
  ['alerts','Alertas','Alerts',Bell]
] as const;
function route(){return window.location.hash.slice(2);}
function Brand(){return <span className="brand"><span className="brand-logo"><i/><i/><i/><i/></span><span>RETAIL<span className="brand-ai"> AI</span></span></span>;}
const repo=import.meta.env.VITE_REPO_URL;
function App(){
  const [page,setPage]=useState(route);
  const [lang,setLang]=useState(localStorage.getItem('retail-lang')??'es');
  const [theme,setTheme]=useState(localStorage.getItem('retail-theme')??'light');
  const [session,setSession]=useState<Session>();
  const [checking,setChecking]=useState(()=>!!route()&&route()!=='login');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [slow,setSlow]=useState(false);
  const t:T=(es,en)=>lang==='en'?en:es;
  useEffect(()=>{
    const onHash=()=>{setPage(route());window.scrollTo(0,0);};
    window.addEventListener('hashchange',onHash);
    const controller=new AbortController();
    const path=route();
    if(path&&path!=='login'){
      api<Session>('/session','GET',undefined,controller.signal).then(setSession).catch(()=>{}).finally(()=>{
        if(!controller.signal.aborted) setChecking(false);
      });
    }else{
      void api('/health','GET',undefined,controller.signal).catch(()=>{});
    }
    return ()=>{controller.abort();window.removeEventListener('hashchange',onHash);};
  },[]);
  useEffect(()=>{document.documentElement.lang=lang;localStorage.setItem('retail-lang',lang);},[lang]);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('retail-theme',theme);},[theme]);
  useEffect(()=>{
    if(!busy&&!checking) return;
    const timer=window.setTimeout(()=>setSlow(true),2800);
    return ()=>{window.clearTimeout(timer);setSlow(false);};
  },[busy,checking]);
  const waking=slow&&<p className="note" role="status">{t('El servidor gratuito puede tardar hasta un minuto en iniciar.','The free server can take up to a minute to start.')}</p>;
  function navigate(to:string){window.location.hash=to?'/'+to:'';}
  async function enter(path:string,body?:unknown){
    setError('');setBusy(true);
    try{setSession(await api<Session>(path,'POST',body));navigate('dashboard');}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  async function logout(){
    try{await api('/logout','POST');setSession(undefined);navigate('');}
    catch(error){setError((error as Error).message);}
  }
  const controls=<><button className="icon-btn language" onClick={()=>setLang(lang==='es'?'en':'es')} aria-label={t('Cambiar idioma a inglés','Switch language to Spanish')}><Globe size={17}/>{lang==='es'?'EN':'ES'}</button><button className="icon-btn" onClick={()=>setTheme(theme==='light'?'dark':'light')} aria-label={theme==='light'?t('Activar modo oscuro','Enable dark mode'):t('Activar modo claro','Enable light mode')}>{theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button></>;
  if(page&&page!=='login'&&session) return <Workspace {...{t,session,page,navigate,controls,logout,error}}/>;
  if(page&&page!=='login'&&checking) return <main className="content"><Feedback t={t} loading={!slow}/>{waking}</main>;
  return <div className="landing"><nav className="landing-nav"><a href="#" aria-label="RETAIL AI"><Brand/></a><div>{controls}{page!=='login'&&<a className="button" href="#/login">{t('Iniciar sesión','Sign in')}</a>}</div></nav>
    {page==='login'?<main className="login-panel panel"><h1>{t('Iniciar sesión','Sign in')}</h1><form onSubmit={(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();const f=new FormData(event.currentTarget);void enter('/login',{email:f.get('email'),password:f.get('password')});}}>
    <Field label={t('Correo electrónico','Email address')}><input name="email" type="email" autoComplete="username" required/></Field>
    <Field label={t('Contraseña','Password')}><input name="password" type="password" autoComplete="current-password" required/></Field>
    <button className="button primary wide" disabled={busy}>{t('Entrar','Sign in')}</button></form>
    <button className="text-button" onClick={()=>void enter('/demo')} disabled={busy}>{t('Abrir la demo','Open demo')}</button>{waking}<Feedback {...{t,error}}/></main>:<main>
      <section className="hero"><div className="hero-copy"><p className="eyebrow">INTELLIGENT FASHION MANAGEMENT</p><h1>{t('El futuro del retail inteligente.','The future of intelligent retail.')}</h1>
      <p>{t('Inventario, ventas y decisiones comerciales en una sola plataforma para empresas de moda.','Inventory, sales and commercial decisions in one platform for fashion businesses.')}</p>
      <button className="button primary" disabled={busy} onClick={()=>void enter('/demo')}>{busy?t('Preparando demo…','Preparing demo…'):t('Explorar la demo','Explore the demo')}<ArrowRight size={18}/></button>{waking}<Feedback {...{t,error}}/></div><div className="hero-image" role="img" aria-label={t('Editorial de moda en tonos piedra','Fashion editorial in stone tones')}/></section>
      <section className="landing-features"><h2>{t('Gestiona cada colección de principio a fin','Manage each collection from end to end')}</h2><div className="grid thirds">
      {[[<Boxes size={25}/>,t('Inventario por tienda','Store inventory'),t('Consulta variantes y registra ajustes, reposiciones y transferencias.','Track variants and record adjustments, replenishments and transfers.')],[<ChartNoAxesCombined size={25}/>,t('Análisis comercial','Commercial analytics'),t('Compara establecimientos, márgenes y previsiones basadas en ventas históricas.','Compare stores, margins and forecasts based on historical sales.')],[<Sparkles size={25}/>,t('Recomendaciones','Recommendations'),t('Consulta el negocio y crea conjuntos ajustados a las existencias, sin clave de IA.','Ask about your business and build in-stock outfits without an AI key.')]].map(([icon,title,description],i)=><article className="panel" key={i}>{icon}<h3>{title}</h3><p>{description}</p></article>)}</div></section>
      <section className="landing-features preview"><h2>{t('Una vista de toda la operación','One view of your operations')}</h2><img src="/dashboard.png" alt={t('Captura real del panel ejecutivo de RETAIL AI','Screenshot of the RETAIL AI executive dashboard')} loading="lazy" decoding="async" width={1280} height={720}/></section>
    </main>}
    <footer><Brand/><span>{t('Datos ficticios de demostración','Fictional demo data')}</span>{repo&&<a href={repo}><GitFork size={17}/> GitHub</a>}</footer>
  </div>;
}

class WorkspaceBoundary extends Component<{t:T;children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    const {t,children}=this.props;
    if(!this.state.failed) return children;
    return <><p className="feedback error" role="alert">{t('No se pudo cargar esta pantalla.','This screen could not be loaded.')}</p><button className="button" onClick={()=>window.location.reload()}>{t('Recargar','Reload')}</button></>;
  }
}

function Workspace({t,session,page,navigate,controls,logout,error}:{t:T;session:Session;page:string;navigate:(s:string)=>void;controls:React.ReactNode;logout:()=>void;error:string}){
  const [revision,setRevision]=useState(0);
  const [collapsed,setCollapsed]=useState(false);
  const [mobile,setMobile]=useState(false);
  const [cart,setCart]=useState<CartLine[]>([]);
  const [store,setStore]=useState('');
  const storesState=useApi<StoreSummary[]>('/stores',revision);
  const stores=storesState.data??[];
  const activeStore=store||stores[0]?.id||'';
  const refresh=()=>setRevision(r=>r+1);
  const props={t,stores,revision,refresh,role:session.role};
  const go=(name:string)=>{navigate(name);setMobile(false);};
  return <div className={'shell '+(collapsed?'collapsed':'')+(mobile?' mobile-open':'')}>
    <aside className="sidebar"><div className="sidebar-brand"><a href="#" aria-label="RETAIL AI"><Brand/></a><button aria-label={collapsed?t('Expandir menú','Expand menu'):t('Plegar menú','Collapse menu')} className="icon-btn collapse" onClick={()=>setCollapsed(!collapsed)}>{collapsed?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}</button></div>
    <nav aria-label={t('Menú principal','Main navigation')}>{pages.map(([name,es,en,Icon])=><button key={name} title={t(es,en)} aria-current={page===name?'page':undefined} onClick={()=>go(name)}><Icon size={19}/><span>{t(es,en)}</span>{name==='sales'&&cart.length>0&&<b>{cart.length}</b>}</button>)}</nav>
    <div className="sidebar-bottom"><button className="button" onClick={logout}><LogOut size={17}/><span>{t('Cerrar sesión','Sign out')}</span></button></div></aside>
    {mobile&&<button className="overlay" aria-label={t('Cerrar menú','Close menu')} onClick={()=>setMobile(false)}/>}
    <div className="workspace"><header className="topbar"><div className="top-context"><button className="icon-btn mobile-button" aria-label={t('Abrir menú','Open menu')} aria-expanded={mobile} onClick={()=>setMobile(!mobile)}><Menu size={21}/></button><span className="context-title">{t('Espacio comercial','Retail workspace')}</span>{session.demo&&<span className="pill">{t('Datos de demostración','Demo data')}</span>}</div><div className="top-controls">{controls}<button className="icon-btn" aria-label={t('Abrir alertas','Open alerts')} onClick={()=>go('alerts')}><Bell size={18}/></button></div></header>
    <main className="content"><Feedback t={t} error={error||storesState.error}/>
    <WorkspaceBoundary key={page} t={t}><Suspense fallback={<Feedback t={t} loading/>}>{page==='inventory'?<Inventory {...props}/>:page==='sales'?<Sales {...props} {...{cart,setCart,setStore}} store={activeStore}/>:page==='stores'?<Stores {...props}/>:page==='shopper'?(stores.length?<Shopper {...props} onCart={(store,lines)=>{setStore(store);setCart(lines);go('sales');}}/>:<Feedback t={t} loading={storesState.loading} empty={!storesState.loading}/>):page==='assistant'?<Assistant {...props} mode={session.mode}/>:page==='forecast'?<Predictions {...props}/>:page==='alerts'?<Alerts {...props}/>:<Dashboard {...props} navigate={go}/>}</Suspense></WorkspaceBoundary>
    </main></div>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
