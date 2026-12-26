import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {Button} from '@astryxdesign/core/Button';
const Riffle=React.lazy(async()=>{const {Riffle}=await import("@lucasmarkes/hairline/react");return {default:Riffle}});
import {KeyRound, NotebookText, LibraryBig, LayoutDashboard, Users, LogOut, Mail, Megaphone} from 'lucide-react';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';

const roots=new Map();
export function mount(id:string,element:any){
  const node=document.getElementById(id);
  if(!node)return;
  if(!roots.has(node))roots.set(node,createRoot(node));
  roots.get(node).render(<Theme theme={neutralTheme}>{element}</Theme>);
}
export function illustrations(){
  mount('files',<React.Suspense fallback={null}><Riffle theme="light" label="Practice question cards"/></React.Suspense>);
  const icons={dashboard:LayoutDashboard,tests:NotebookText,keys:KeyRound,moderators:LibraryBig,users:Users,announcements:Megaphone,messages:Mail,logout:LogOut};
  document.querySelectorAll<HTMLElement>('.admin-nav-item').forEach(el=>{
    const Icon=icons[el.dataset.adminTab!];
    const slot=document.createElement('span');
    el.prepend(slot);
    createRoot(slot).render(<Icon size={18}/>);
  });
}
type Test={_id:string,name:string,price:number,status:string,active:boolean,academyName:string,totalQuestions:number};
type Props={api:(path:string,opts?:RequestInit)=>Promise<any>, select:(tab:string)=>void};
export function Overview({api,select}:Props){
  const [tests,set]=useState<Test[]>([]);
  useEffect(()=>{api('/api/admin/tests').then(set).catch(()=>set([]))},[]);
  return <section className="work"><div className="page-header"><h2>Test library</h2><button className="btn btn-primary" onClick={()=>select('tests')}>Manage tests →</button></div>
  {!tests.length && <p>Create a test and upload questions to get started.</p>}
  {tests.slice(-5).reverse().map(t=><div className="record" key={t._id}><div><strong>{t.name}</strong><small>{t.academyName} · {t.totalQuestions} {t.totalQuestions===1?"question":"questions"} · {t.active?t.status==='live'?'Live':'Scheduled':'Hidden'}</small></div>
  <span>{t.price?'Rs '+t.price:'Free'}</span><button className="btn btn-ghost" onClick={()=>navigator.clipboard.writeText(location.origin+location.pathname+'?test='+t._id).then(()=>alert('Test link copied'),()=>prompt('Copy test link',location.origin+location.pathname+'?test='+t._id))}>Copy link</button></div>)}
  <button className="btn btn-primary mt-16" onClick={()=>select('keys')}>Manage access keys</button></section>
}
type Pass={completed:number,history?:{correctCount:number,totalQuestions:number,expired?:boolean}[],result?:{correctCount:number,totalQuestions:number},_id:string,suffix:string,state:string,expiresAt:string,buyer?:{email:string},student?:{name:string},price:number};
function status(p:Pass){return p.state==='unused'&&Date.parse(p.expiresAt)<=Date.now()?'expired':p.state}
function download(lines:string[]){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));
  link.download='prepgate-keys.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
export function Keys({api,select}:Props){
  const [tests,set]=useState<Test[]>([]),[id,choose]=useState(''),[rows,list]=useState<Pass[]>([]),[codes,save]=useState<string[]>([]);
  const [busy,lock]=useState(false),[error,warn]=useState(''),[filter,search]=useState('');
  const path='/api/admin/tests/'+id+'/keys';
  useEffect(()=>{api('/api/admin/tests').then((items:Test[])=>{
    const paid=items.filter(t=>t.price);set(paid);choose(paid[0]?._id||'');
  }).catch(e=>warn(e.message))},[]);
  const revision=React.useRef(0);
  function update(data:Pass[]){
    const visible=data.filter(p=>!['revoked','expired'].includes(status(p)));
    list(visible);
    const valid=new Set(visible.map(p=>p.buyer?.email?.toLowerCase()+','+p.suffix));
    save(batch=>batch.filter(line=>valid.has(line.split(',')[0].toLowerCase()+','+line.slice(line.split(',')[1].length===6?-2:-4))));
  }
  useEffect(()=>{list([]);save([]);search('');warn('')},[id]);
  useEffect(()=>{
    if(!id||busy)return;
    const refresh=async()=>{
      if(document.hidden)return;
      const token=++revision.current;
      try{
        const data=await api(path);
        if(token===revision.current)update(data);
      }catch(e){if(token===revision.current)warn(e.message)}
    };
    void refresh();
    const timer=setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{revision.current++;clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
  },[id,busy]);
  useEffect(()=>{
    const next=rows.reduce((time,p)=>p.state==='unused'?Math.min(time,Date.parse(p.expiresAt)):time,Infinity);
    if(!Number.isFinite(next))return;
    const timer=setTimeout(()=>update(rows),Math.min(2147483647,Math.max(0,next-Date.now())));
    return ()=>clearTimeout(timer);
  },[rows]);
  async function change(key:string,body?:object){
    revision.current++;lock(true);warn('');
    try{
      const data=await api(path+key,{method:key?'DELETE':'POST',body:JSON.stringify(body)});
      if(data.codes)save(data.codes.map((code:string,i:number)=>(body as any).emails[i]+","+code));
      if(key)update(rows.filter(p=>'/'+p._id!==key));
      else document.querySelector<HTMLFormElement>('#keys .issue')?.reset();
    }catch(e){warn(e.message)}finally{lock(false)}
  }
  const [copied,mark]=useState('');
  useEffect(()=>{if(!codes.length)mark('')},[codes.length]);
  async function copyTicket(message:string){
    try{await navigator.clipboard.writeText(message);mark(message)}
    catch{warn('Select the email and code to copy them manually.')}
  }
  const redeemed=rows.filter(p=>['active','used'].includes(p.state));
  return <section className="work">
  {error&&<p role="alert">{error}</p>}
  {!id?<button className="btn btn-primary" onClick={()=>select('tests')}>Set a price on a test first →</button>:<>
  <label>Paid test<select disabled={busy} className="form-select" value={id} onChange={e=>choose(e.target.value)}>{tests.map(t=><option key={t._id} value={t._id}>{t.academyName} · {t.name} · Rs {t.price}</option>)}</select></label>
  <p className="mt-16">{rows.length} issued · {redeemed.length} redeemed · Rs {redeemed.reduce((sum,p)=>sum+p.price,0).toLocaleString()} face value</p>
  <p>Verify payment separately. One private key gives the registered buyer three timed attempts.</p>
  <form className="issue" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);change('',{emails:String(f.get('emails')).trim().split(/[\s,;]+/),days:Number(f.get('days'))})}}>
  <label>Registered buyer emails<textarea className="form-input" name="emails" required placeholder="One email per line, up to 500"/></label>
  <label>Days to claim<input className="form-input" name="days" type="number" required min="1" max="365" defaultValue="30"/></label>
  <button className="btn btn-primary" disabled={busy||!!codes.length}>Generate keys</button></form>
  {!!codes.length&&<div className="batch"><strong>Save now. Full keys appear only once.</strong>
    <div className="tickets">{codes.map(line=>{
      const [email,code]=line.split(',');
      const message=email+'\nCode: '+code;
      return <div className="ticket" key={line}>
        <div>{email}<br/><strong>Code: {code}</strong></div>
        <button className="btn btn-ghost" onClick={()=>copyTicket(message)}>{copied===message?'Copied ✓':'Copy'}</button>
      </div>
    })}</div>
  <Button variant="primary" label="Download CSV" onClick={()=>download(['Email,Key',...codes.map(line=>line.replace(/^[=+@-]/,"' $&"))])}/> <button className="btn btn-ghost" onClick={()=>save([])}>Done</button></div>}
  <input className="form-input" aria-label="Filter keys" placeholder="Search by email, name, key ending or status" value={filter} onChange={e=>search(e.target.value)}/>
  {rows.filter(p=>[p.suffix,p.buyer?.email,status(p),p.student?.name].join(' ').toLowerCase().includes(filter.toLowerCase())).map(p=><div key={p._id} className="record"><div><strong>•••• {p.suffix}</strong><small>{p.buyer?.email}</small><small>{p.student?.name||'Claim by '+new Date(p.expiresAt).toLocaleDateString()}</small></div><span>{status(p)} {p.student&&<small>{p.completed}/3 attempts completed</small>}{p.history?.map((r,i)=><small key={i}>#{i+1} · {r.expired?'Expired':r.correctCount+'/'+r.totalQuestions}</small>)}</span>
  {['unused','active'].includes(status(p))&&<button className="btn btn-ghost" disabled={busy} onClick={()=>confirm('Revoke this key and stop access?')&&change('/'+p._id)}>Revoke</button>}</div>)}</>}
  </section>
}
