import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownUp, Check, ChevronDown, ClipboardList, Cloud, CloudOff, HardHat, MapPin, Plus, Search, Send, ShieldCheck, SlidersHorizontal, Wifi, WifiOff, X } from 'lucide-react';
import { getLocalNotes, markSynced, saveLocal } from './offline';
import { TRADES, type FieldNote, type Trade } from './types';

type StoredNote = FieldNote & { synced: boolean };
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));

export default function App() {
  const [notes, setNotes] = useState<StoredNote[]>([]);
  const [query, setQuery] = useState('');
  const [tradeFilter, setTradeFilter] = useState('All trades');
  const [text, setText] = useState('');
  const [trade, setTrade] = useState<Trade>('General');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [serverAvailable, setServerAvailable] = useState(false);

  const refresh = useCallback(async () => {
    if (navigator.onLine) {
      try {
        const response = await fetch('/api/notes');
        if (response.ok) {
          const payload = await response.json() as { notes: FieldNote[] };
          const localBeforeMerge = await getLocalNotes();
          const pendingIds = new Set(localBeforeMerge.filter(note => !note.synced).map(note => note.id));
          for (const note of payload.notes) {
            if (!pendingIds.has(note.id)) await saveLocal({ ...note, synced: true });
          }
        }
      } catch { /* Keep the local cache usable when the API is unavailable. */ }
    }
    const local = await getLocalNotes();
    setNotes(local);
  }, []);

  const syncPending = useCallback(async () => {
    if (!navigator.onLine) return;
    const local = await getLocalNotes();
    const pending = local.filter(note => !note.synced);
    for (const note of pending) {
      try {
        const response = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(note) });
        if (!response.ok) continue;
        await markSynced(note.id);
      } catch { break; }
    }
    await refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
    const onOnline = () => { setOnline(true); void syncPending(); };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    void fetch('/api/health').then(r => setServerAvailable(r.ok)).catch(() => setServerAvailable(false));
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, [refresh, syncPending]);

  useEffect(() => { if (online) void syncPending(); }, [online, syncPending]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return notes.filter(note => (tradeFilter === 'All trades' || note.trade === tradeFilter)
      && (!q || [note.text, note.trade, note.location].some(value => value.toLocaleLowerCase().includes(q))));
  }, [notes, query, tradeFilter]);

  async function submitNote(event: React.FormEvent) {
    event.preventDefault();
    const cleanText = text.trim(); const cleanLocation = location.trim();
    if (!cleanText || !cleanLocation || saving) return;
    setSaving(true);
    const note: StoredNote = { id: crypto.randomUUID(), text: cleanText, trade, location: cleanLocation, createdAt: new Date().toISOString(), synced: false };
    try {
      await saveLocal(note);
      await refresh();
      setText(''); setLocation(''); setShowComposer(false);
      setToast(online ? 'Note saved. Syncing to the server…' : 'Saved on this device. It will sync when you’re back online.');
      if (online) await syncPending();
    } catch {
      setToast('Could not save this note locally. Check available device storage and try again.');
    } finally { setSaving(false); window.setTimeout(() => setToast(''), 4200); }
  }

  const pendingCount = notes.filter(note => !note.synced).length;
  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Fieldnotes home"><span className="brand-mark"><ClipboardList size={20}/></span><span>fieldnotes<span className="brand-period">.</span></span></a>
      <div className="topbar-right"><span className={`connection-pill ${online ? 'is-online' : 'is-offline'}`}>{online ? <Wifi size={13}/> : <WifiOff size={13}/>} {online ? 'Online' : 'Offline mode'}</span><div className="avatar">FC</div></div>
    </header>
    <section className="hero" id="top">
      <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> CREW KNOWLEDGE, CAPTURED</div><h1>Good work leaves<br/><em>a paper trail.</em></h1><p>Field notes from the people who know the site best. Capture what matters, find it when you need it.</p><div className="hero-meta"><span><ShieldCheck size={15}/> Built for the field</span><span><Cloud size={15}/> Offline-tolerant</span></div></div>
      <div className="hero-graphic" aria-hidden="true"><div className="graphic-grid"/><div className="graphic-card card-back"><span>FIELD REPORT / 024</span><div className="fake-lines"><i/><i/><i/></div></div><div className="graphic-card card-front"><div className="graphic-card-top"><span className="green-dot"/> SITE NOTE</div><div className="graphic-big">Keep the<br/><b>details.</b></div><div className="graphic-card-foot"><span>CREW LOG</span><span>01 / 26</span></div></div><div className="graphic-stamp"><HardHat size={21}/><span>ON SITE<br/>ON RECORD</span></div></div>
    </section>
    <section className="workspace">
      <div className="section-heading"><div><div className="eyebrow dark"><span className="eyebrow-line"/> THE SITE LOG</div><h2>Field notes <span className="count">{notes.length.toString().padStart(2, '0')}</span></h2></div><button className="primary-button" onClick={() => setShowComposer(true)}><Plus size={17}/> New field note</button></div>
      <div className="toolbar"><label className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search notes, trades, locations…" aria-label="Search field notes"/>{query && <button className="clear-search" onClick={() => setQuery('')} aria-label="Clear search"><X size={15}/></button>}<kbd>⌘ K</kbd></label><label className="filter-select"><SlidersHorizontal size={15}/><select value={tradeFilter} onChange={e => setTradeFilter(e.target.value)} aria-label="Filter by trade"><option>All trades</option>{TRADES.map(item => <option key={item}>{item}</option>)}</select><ChevronDown size={14}/></label><button className="sort-button" onClick={() => setNotes(current => [...current].reverse())} title="Reverse note order"><ArrowDownUp size={16}/></button></div>
      <div className="results-label"><span>{query ? `${filtered.length} MATCHING NOTES` : 'LATEST NOTES'}</span><span>{pendingCount ? `${pendingCount} WAITING TO SYNC` : 'ALL NOTES SYNCED'}</span></div>
      {filtered.length ? <div className="notes-list">{filtered.map((note, index) => <article className="note-row" key={note.id}><div className="note-index">{String(index + 1).padStart(2, '0')}</div><div className="note-main"><div className="note-tags"><span className={`trade-tag trade-${note.trade.toLowerCase()}`}>{note.trade}</span>{!note.synced && <span className="pending-tag"><Activity size={11}/> LOCAL ONLY</span>}</div><p className="note-text">{note.text}</p><div className="note-meta"><span><MapPin size={13}/>{note.location}</span><span className="meta-dot">·</span><span>{formatDate(note.createdAt)}</span></div></div><div className="note-status" title={note.synced ? 'Synced to server' : 'Waiting to sync'}>{note.synced ? <Check size={16}/> : <CloudOff size={16}/>}</div></article>)}</div> : <div className="empty-state"><div className="empty-icon"><Search size={21}/></div><h3>{notes.length ? 'No notes found' : 'The log starts here.'}</h3><p>{notes.length ? 'Try another search term or change the trade filter.' : 'Capture the first useful detail from your site.'}</p>{!notes.length && <button className="text-button" onClick={() => setShowComposer(true)}>Create your first note <span>→</span></button>}</div>}
      <footer className="workspace-footer"><span>FIELDNOTES / CREW LOG</span><span>{serverAvailable ? 'SERVER CONNECTED' : 'LOCAL-FIRST MODE'} <span className="footer-dot"/></span></footer>
    </section>
    <footer className="page-footer"><span>LESS GUESSWORK. BETTER HANDOVERS.</span><span>MADE FOR THE PEOPLE ON SITE.</span></footer>
    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
    {showComposer && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowComposer(false); }}><section className="composer" role="dialog" aria-modal="true" aria-labelledby="composer-title"><div className="composer-head"><div><div className="eyebrow dark"><span className="eyebrow-line"/> NEW ENTRY</div><h2 id="composer-title">Add a field note<span className="brand-period">.</span></h2></div><button className="icon-button" onClick={() => setShowComposer(false)} aria-label="Close"><X size={19}/></button></div><form onSubmit={submitNote}><label className="field-label" htmlFor="note-text">WHAT HAPPENED?</label><textarea id="note-text" value={text} onChange={e => setText(e.target.value)} maxLength={2000} placeholder="Record the detail someone on the next shift will need…" required autoFocus/><div className="character-count">{text.length} / 2,000</div><div className="form-grid"><label><span className="field-label">TRADE</span><select value={trade} onChange={e => setTrade(e.target.value as Trade)}>{TRADES.map(item => <option key={item}>{item}</option>)}</select></label><label><span className="field-label">LOCATION</span><span className="location-input"><MapPin size={15}/><input value={location} onChange={e => setLocation(e.target.value)} maxLength={160} placeholder="e.g. Level 2, North wing" required/></span></label></div><div className="composer-note"><Cloud size={15}/><span>{online ? 'Saved locally first, then synced to the server.' : 'Offline right now. This note stays on this device and syncs when reconnected.'}</span></div><button className="primary-button submit-button" type="submit" disabled={!text.trim() || !location.trim() || saving}>{saving ? 'Saving…' : 'Save field note'} <Send size={15}/></button></form></section></div>}
  </main>;
}
