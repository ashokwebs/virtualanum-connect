import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  Columns2,
  Database,
  Globe,
  MessageSquare,
  Moon,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { AttendanceView } from './components/AttendanceView.js';
import { CommsWorkspace } from './components/CommsWorkspace.js';
import { EcoPayView } from './components/EcoPayView.js';
import { SqlWorkbench } from './components/SqlWorkbench.js';
import { VerificationView } from './components/VerificationView.js';
import { getBrowserDb, getSyncChannel, notifyOtherTabs } from './db/client.js';
import { getChannels, getMembers, verifyAuditChain } from './db/repository.js';
import { runVerificationSuite } from './db/selfChecks.js';
import type { CheckResult, LedgerVerificationResult, Locale, Member } from './db/types.js';
import { ROLE_LABELS, TEXT } from './i18n/strings.js';

type TabKey = 'comms' | 'attendance' | 'ecopay' | 'sql' | 'verify';

export function App() {
  const [db, setDb] = useState<PGlite | null>(null);
  const [bootError, setBootError] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [actorId, setActorId] = useState<number>(2); // Prof. Marc-Antoine Désir (Teacher)
  const [locale, setLocale] = useState<Locale>('en');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [tab, setTab] = useState<TabKey>('comms');
  const [splitMode, setSplitMode] = useState(true); // Open with the signature Split Live Demo ready!
  const [refreshToken, setRefreshToken] = useState(0);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [ledgerStatus, setLedgerStatus] = useState<LedgerVerificationResult | null>(null);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const instance = await getBrowserDb();
        const [mList, auditRes, checkRes] = await Promise.all([
          getMembers(instance),
          verifyAuditChain(instance),
          runVerificationSuite(),
        ]);
        if (!mounted) return;
        setDb(instance);
        setMembers(mList);
        setLedgerStatus(auditRes);
        setChecks(checkRes);
      } catch (err) {
        if (mounted) setBootError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const ch = getSyncChannel();
    if (!ch) return;
    const onMsg = () => {
      setRefreshToken((n) => n + 1);
    };
    ch.addEventListener('message', onMsg);
    return () => ch.removeEventListener('message', onMsg);
  }, []);

  const actor = members.find((m) => m.id === actorId) ?? members[0];

  useEffect(() => {
    if (!db || !actor) return;
    Promise.all([getChannels(db, actor), verifyAuditChain(db)]).then(([chs, auditRes]) => {
      setUnreadTotal(chs.reduce((s, c) => s + (c.unread_count ?? 0), 0));
      setLedgerStatus(auditRes);
    });
  }, [db, actor, refreshToken]);

  const handleMutate = useCallback(
    (msg: string) => {
      setRefreshToken((n) => n + 1);
      notifyOtherTabs(msg);
      showToast(msg);
    },
    [showToast]
  );

  const t = TEXT[locale];
  const passedChecks = checks.filter((c) => c.passed).length;

  if (bootError) {
    return (
      <div style={{ padding: 32, maxWidth: 640, margin: '40px auto' }} className="panel">
        <h2 style={{ color: 'var(--crimson)' }}>PostgreSQL Initialization Error</h2>
        <p className="mono">{bootError}</p>
      </div>
    );
  }

  if (!db || !actor) {
    return (
      <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink-muted)' }}>
        <div style={{ fontWeight: 800, fontSize: 18, color: 'var(--ink)', marginBottom: 6 }}>{t.appName}</div>
        <div>Starting embedded PostgreSQL (PGlite WASM)…</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark">V</div>
            <div>
              <h1 className="brand-title">{t.appName}</h1>
              <div className="brand-tags">
                <span className="eco-tag">#VIRTUALANUM</span>
                <span className="eco-tag">#ECOLANUM</span>
                <span className="eco-tag">#ECOPAY</span>
                <span className="eco-tag">#ECCLESIA</span>
              </div>
            </div>
          </div>

          <div className="controls-group">
            <button
              type="button"
              className={`status-pill ${ledgerStatus?.valid ? 'pill-emerald' : 'pill-crimson'}`}
              onClick={() => setTab('verify')}
            >
              {ledgerStatus?.valid ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
              {ledgerStatus?.valid
                ? `${t.ledgerOk} (${ledgerStatus.totalEntries}/${ledgerStatus.totalEntries})`
                : t.ledgerBad}
            </button>

            {checks.length > 0 && (
              <button
                type="button"
                className={`status-pill ${passedChecks === checks.length ? 'pill-cobalt' : 'pill-crimson'}`}
                onClick={() => setTab('verify')}
              >
                <span className="mono">
                  {passedChecks}/{checks.length}
                </span>{' '}
                {t.checksLabel}
              </button>
            )}

            <select
              className="select"
              value={actor.id}
              onChange={(e) => setActorId(Number(e.target.value))}
              aria-label="Active Member Role"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({ROLE_LABELS[locale][m.role]})
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`btn btn-sm ${tab === 'comms' && splitMode ? 'btn-cobalt' : ''}`}
              onClick={() => {
                setTab('comms');
                setSplitMode((v) => !v);
              }}
            >
              <Columns2 size={14} /> {tab === 'comms' && splitMode ? t.exitSplit : t.splitDemo}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLocale((l) => (l === 'en' ? 'fr' : 'en'))}
              aria-label="Toggle Language"
            >
              <Globe size={14} /> {locale.toUpperCase()}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            </button>
          </div>
        </div>
      </header>

      <nav className="nav-tabs" aria-label="Workspace sections">
        <div className="nav-tabs-inner">
          <button
            type="button"
            className={`tab-btn ${tab === 'comms' ? 'active' : ''}`}
            onClick={() => setTab('comms')}
          >
            <MessageSquare size={15} /> {t.tabs.comms}
            {unreadTotal > 0 && <span className="tab-badge">{unreadTotal}</span>}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'attendance' ? 'active' : ''}`}
            onClick={() => setTab('attendance')}
          >
            <CheckSquare size={15} /> {t.tabs.attendance}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'ecopay' ? 'active' : ''}`}
            onClick={() => setTab('ecopay')}
          >
            <Receipt size={15} /> {t.tabs.ecopay}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'sql' ? 'active' : ''}`}
            onClick={() => setTab('sql')}
          >
            <Database size={15} /> {t.tabs.sql}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'verify' ? 'active' : ''}`}
            onClick={() => setTab('verify')}
          >
            <ShieldCheck size={15} /> {t.tabs.verify}
          </button>
        </div>
      </nav>

      <main className="main-wrap">
        {tab === 'comms' && (
          <CommsWorkspace
            db={db}
            members={members}
            actor={actor}
            locale={locale}
            splitMode={splitMode}
            onToggleSplit={() => setSplitMode((v) => !v)}
            refreshToken={refreshToken}
            onMutate={handleMutate}
          />
        )}
        {tab === 'attendance' && (
          <AttendanceView
            db={db}
            actor={actor}
            locale={locale}
            refreshToken={refreshToken}
            onMutate={handleMutate}
          />
        )}
        {tab === 'ecopay' && (
          <EcoPayView
            db={db}
            actor={actor}
            locale={locale}
            refreshToken={refreshToken}
            onMutate={handleMutate}
          />
        )}
        {tab === 'sql' && <SqlWorkbench db={db} locale={locale} refreshToken={refreshToken} />}
        {tab === 'verify' && (
          <VerificationView
            db={db}
            locale={locale}
            refreshToken={refreshToken}
            ledgerStatus={ledgerStatus}
            checks={checks}
            onChecksUpdated={setChecks}
            onLedgerUpdated={setLedgerStatus}
            onMutate={handleMutate}
          />
        )}
      </main>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
