'use client';
import { useEffect, useState } from 'react';
import { CalendarDays, ExternalLink, RefreshCw, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Source = { label?: string; url?: string };
type Comparable = { title?: string; price?: number; km?: number; year?: number; location?: string; url?: string };
type Analysis = {
  identity?: string; market?: string; recommended_price?: number; phases?: string;
  maintenance?: string; risks?: string; advice?: string;
  comparables?: Comparable[]; sources?: Source[];
};
type Lead = {
  event_id: string; listing_url: string; start_at: string; agent_code: string | null;
  vehicle: string; calendar_price: number | null; listing_price: number | null;
  listing_status: 'accessible' | 'disabled' | 'unverified' | 'pending';
  analysis_status: 'pending' | 'partial' | 'complete'; analysis: Analysis;
  checked_at: string;
};
type Sync = { checked_at: string; first_day: string; last_day: string; matched_count: number };
const months = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const fmt = (n: number) => n.toLocaleString('fr-FR', {style:'currency',currency:'EUR',maximumFractionDigits:0});
const dt = (v: string) => new Date(v).toLocaleString('fr-FR',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'});
const time = (v: string) => new Date(v).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit'});
const status = {accessible:'Annonce consultée',disabled:'Annonce désactivée',unverified:'Annonce non vérifiée',pending:'En attente'};
const labels = {ML:'Maveryk',LJ:'Loïck',AR:'Axel',EF:'Evan',CP:'Charles'} as Record<string,string>;
function today() {
  const p = new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date());
  return ['year','month','day'].map(k=>Number(p.find(x=>x.type===k)?.value));
}
function safeUrl(v?: string) {
  try { const u = new URL(v || ''); return u.protocol === 'https:' ? u.href : null; } catch { return null; }
}
function SourceLink({url,label}:{url?:string;label:string}) {
  const href=safeUrl(url); return href ? <a href={href} target="_blank" rel="noopener noreferrer" style={{color:'#7dd3fc',overflowWrap:'anywhere'}}>{label} <ExternalLink size={13} style={{verticalAlign:'middle'}}/></a> : <span>{label}</span>;
}
function Section({title,value}:{title:string;value?:string}) {
  return <section style={{borderTop:'1px solid rgba(148,163,184,.2)',paddingTop:12}}><h4 style={{margin:'0 0 5px',color:'#93c5fd'}}>{title}</h4><p style={{margin:0,whiteSpace:'pre-line',lineHeight:1.55}}>{value || 'Non vérifié à ce stade.'}</p></section>;
}
export default function LeadsAVenir() {
  const [[year,month,day],setDate] = useState(today);
  const [leads,setLeads]=useState<Lead[]>([]);
  const [sync,setSync]=useState<Sync|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  const date = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  const days = new Date(Date.UTC(year,month,0)).getUTCDate();
  const currentYear=today()[0];
  const setPart=(y:number,m:number,d:number)=>setDate([y,m,Math.min(d,new Date(Date.UTC(y,m,0)).getUTCDate())]);
  useEffect(()=>{
    let cancelled=false;
    setLoading(true);setError('');setLeads([]);setSync(null);
    async function read() {
      const [a,b]=await Promise.all([
        supabase.from('blois_upcoming_leads').select('event_id,listing_url,start_at,agent_code,vehicle,calendar_price,listing_price,listing_status,analysis_status,analysis,checked_at').eq('appointment_day',date).eq('active',true).order('start_at').order('event_id'),
        supabase.from('blois_upcoming_lead_sync').select('checked_at,first_day,last_day,matched_count').eq('id',1).maybeSingle()
      ]);
      if(cancelled)return;
      if(a.error||b.error) setError('Impossible de charger les données. Vérifiez votre connexion et vos droits.');
      else {setLeads((a.data||[]) as Lead[]);setSync(b.data as Sync|null);}
      setLoading(false);
    }
    read().catch(()=>{if(!cancelled){setError('Connexion indisponible. Réessayez.');setLoading(false);}});
    return ()=>{cancelled=true;};
  },[date,refresh]);
  return <>
    <div className="card">
      <div style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',gap:12,alignItems:'center'}}>
        <div><h3 style={{display:'flex',alignItems:'center',gap:8}}><CalendarDays size={20}/> Vroom Market Blois</h3><p className="muted">Préparation des rendez-vous · contrôles à 7 h, 11 h, 14 h et 19 h (Paris).</p></div>
        <button className="btn" onClick={()=>setRefresh(v=>v+1)} disabled={loading}><RefreshCw size={16}/> Relire les données</button>
      </div>
      <div style={{display:'flex',flexWrap:'wrap',gap:12,marginTop:16}}>
        <label style={{display:'grid',gap:5}}>Année<select value={year} onChange={e=>setPart(Number(e.target.value),month,day)}>{Array.from({length:Math.max(3,currentYear-2026+3)},(_,i)=>2026+i).map(y=><option key={y}>{y}</option>)}</select></label>
        <label style={{display:'grid',gap:5}}>Mois<select value={month} onChange={e=>setPart(year,Number(e.target.value),day)}>{months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></label>
        <label style={{display:'grid',gap:5}}>Jour<select value={day} onChange={e=>setPart(year,month,Number(e.target.value))}>{Array.from({length:days},(_,i)=>i+1).map(d=><option key={d}>{d}</option>)}</select></label>
        <button onClick={()=>setDate(today())} style={{alignSelf:'end'}}>Aujourd’hui</button>
      </div>
      {sync && <p className="muted" style={{marginTop:14}}>Dernière collecte : {dt(sync.checked_at)} · Période vérifiée du {sync.first_day.split('-').reverse().join('/')} au {sync.last_day.split('-').reverse().join('/')}.</p>}
    </div>
    {loading ? <div className="card" role="status">Chargement…</div> : error ? <div className="card" role="alert">{error}</div> : !sync ? <div className="card">Aucune collecte disponible pour votre compte.</div> : <>
      {(date<sync.first_day||date>sync.last_day) && <div className="card"><p>Cette date est hors de la dernière période contrôlée. Les éventuelles fiches conservées ne sont pas actualisées.</p></div>}
      {!leads.length ? <div className="card"><p>{date>=sync.first_day&&date<=sync.last_day ? 'Aucun rendez-vous avec un lien Leboncoin détecté à cette date lors du dernier contrôle.' : 'Aucune fiche disponible pour cette date.'}</p></div> : leads.map(l=>{
        const a=l.analysis||{}; const color=l.listing_status==='accessible'?'#86efac':l.listing_status==='disabled'?'#fca5a5':'#fcd34d';
        return <article className="card" key={l.event_id+'|'+l.listing_url} style={{display:'grid',gap:12}}>
          <div style={{display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:8}}><strong>{time(l.start_at)} · {l.agent_code ? labels[l.agent_code]||l.agent_code : 'Agent non renseigné'}</strong><span style={{color,fontWeight:700}}>{status[l.listing_status]}</span></div>
          <div><h3 style={{margin:'0 0 5px'}}>{l.vehicle}</h3>{a.identity && <p className="muted">{a.identity}</p>}<SourceLink url={l.listing_url} label="Ouvrir l’annonce Leboncoin"/></div>
          <div style={{display:'flex',gap:24,flexWrap:'wrap'}}><div><div className="muted">Prix agenda</div><strong>{l.calendar_price===null?'Non renseigné':fmt(l.calendar_price)}</strong></div><div><div className="muted">Prix annonce</div><strong>{l.listing_price===null?'Non vérifié':fmt(l.listing_price)}</strong></div><div><div className="muted">Prix de vente conseillé</div><strong style={{color:'#86efac'}}>{l.listing_status==='accessible'&&typeof a.recommended_price==='number'?fmt(a.recommended_price):'À confirmer'}</strong></div></div>
          {l.listing_price!==null&&l.calendar_price!==null&&l.listing_price!==l.calendar_price&&<p style={{color:'#fcd34d',margin:0}}><AlertTriangle size={15}/> Écart agenda / annonce : {fmt(l.listing_price-l.calendar_price)}</p>}
          {l.analysis_status!=='complete'&&<p className="muted">Analyse {l.analysis_status==='pending'?'en attente':'partielle'} — les données manquantes ne sont pas estimées.</p>}
          <Section title="Marché & stratégie de prix" value={a.market}/>
          <Section title="Phases & évolutions du modèle" value={a.phases}/>
          <Section title="Entretien & distribution" value={a.maintenance}/>
          <Section title="Défauts connus & points de vigilance" value={a.risks}/>
          <section style={{borderTop:'1px solid rgba(148,163,184,.2)',paddingTop:12}}>
            <h4 style={{margin:'0 0 8px',color:'#93c5fd'}}>Annonces comparables</h4>
            {Array.isArray(a.comparables)&&a.comparables.length ? <div style={{display:'grid',gap:8}}>{a.comparables.map((c,i)=><div key={i} style={{padding:10,border:'1px solid rgba(148,163,184,.22)',borderRadius:8}}><SourceLink url={c.url} label={c.title||'Annonce'}/><div className="muted">{[c.year,c.km!=null?c.km.toLocaleString('fr-FR')+' km':null,c.location,c.price!=null?fmt(c.price):null].filter(v=>v!=null).join(' · ')}</div></div>)}</div> : <p>Aucune comparaison vérifiée.</p>}
          </section>
          <Section title="Conseils pour le rendez-vous" value={a.advice}/>
          {Array.isArray(a.sources)&&a.sources.length>0&&<details><summary>Sources techniques et marché</summary><ul>{a.sources.map((s,i)=><li key={i}><SourceLink url={s.url} label={s.label||'Source'}/></li>)}</ul></details>}
          <p className="muted" style={{margin:0}}>Dernier contrôle : {dt(l.checked_at)} · Les prix affichés ne sont pas des prix de transaction.</p>
        </article>;
      })}
    </>}
  </>;
}
