import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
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
  const [actorId, setActorId] = useState<number>(2);
  const [locale, setLocale] = useState<Locale>('en');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [tab, setTab] = useState<TabKey>('comms');
  const [splitMode, setSplitMode] = useState(true);
  const [refreshToken, setRefreshToken] = useState(0);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [ledgerStatus, setLedgerStatus] = useState<LedgerVerificationResult | null>(null);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const showStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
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
      showStatus(msg);
    },
    [showStatus]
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
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, color: 'var(--ink)', marginBottom: 6 }}>
          {t.appName}
        </div>
        <div>Starting embedded PostgreSQL (PGlite WASM)…</div>
      </div>
    );
  }

  const navItems: { key: TabKey; label: string; icon: React.ReactNode; badge?: number }[] = [
    { key: 'comms', label: t.tabs.comms, icon: <MessageSquare size={15} />, badge: unreadTotal },
    { key: 'attendance', label: t.tabs.attendance, icon: <CheckSquare size={15} /> },
    { key: 'ecopay', label: t.tabs.ecopay, icon: <Receipt size={15} /> },
    { key: 'sql', label: t.tabs.sql, icon: <Database size={15} /> },
    { key: 'verify', label: t.tabs.verify, icon: <ShieldCheck size={15} /> },
  ];

  return (
    <div className="shell-layout">
      <aside className="shell-rail">
        <div>
          <div className="rail-brand">
            <div className="rail-mark">V</div>
            <div>
              <h1 className="rail-title">{t.appName}</h1>
              <div className="rail-sub">Port-de-Paix · Ecolanum</div>
            </div>
          </div>

          <nav className="rail-nav" aria-label="Workspace sections">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`rail-link ${tab === item.key ? 'active' : ''}`}
                onClick={() => setTab(item.key)}
              >
                <span className="rail-link-inner">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge ? <span className="rail-badge">{item.badge}</span> : null}
              </button>
            ))}
          </nav>
        </div>

        <div className="rail-footer">
          <div>
            <label className="rail-field-label" htmlFor="role-select">
              {locale === 'fr' ? 'Rôle actif' : 'Active Role'}
            </label>
            <select
              id="role-select"
              className="rail-select"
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
          </div>

          <div className="rail-status-list">
            <button type="button" className="rail-status-btn" onClick={() => setTab('verify')}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {ledgerStatus?.valid ? (
                  <ShieldCheck size={13} color="#34d399" />
                ) : (
                  <ShieldAlert size={13} color="#f87171" />
                )}
                {ledgerStatus?.valid ? t.ledgerOk : t.ledgerBad}
              </span>
              <span className="mono">
                {ledgerStatus ? `${ledgerStatus.totalEntries}/${ledgerStatus.totalEntries}` : ''}
              </span>
            </button>

            {checks.length > 0 && (
              <button type="button" className="rail-status-btn" onClick={() => setTab('verify')}>
                <span>{t.checksLabel}</span>
                <span className="mono" style={{ color: '#34d399' }}>
                  {passedChecks}/{checks.length}
                </span>
              </button>
            )}
          </div>

          <div className="rail-utility-row">
            <button
              type="button"
              className="rail-util-btn"
              onClick={() => setLocale((l) => (l === 'en' ? 'fr' : 'en'))}
              aria-label="Toggle Language"
            >
              <Globe size={13} /> {locale.toUpperCase()}
            </button>
            <button
              type="button"
              className="rail-util-btn"
              onClick={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </div>
        </div>
      </aside>

      <div className="workspace-col">
        <div className="mobile-nav">
          <div className="mobile-nav-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="rail-mark" style={{ width: 28, height: 28, fontSize: 15 }}>V</div>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16 }}>
                {t.appName}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="rail-util-btn"
                onClick={() => setLocale((l) => (l === 'en' ? 'fr' : 'en'))}
              >
                <Globe size={12} /> {locale.toUpperCase()}
              </button>
              <button
                type="button"
                className="rail-util-btn"
                onClick={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
              >
                {theme === 'light' ? <Moon size={12} /> : <Sun size={12} />}
              </button>
            </div>
          </div>
          <div className="mobile-tabs-row">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`mobile-tab ${tab === item.key ? 'active' : ''}`}
                onClick={() => setTab(item.key)}
              >
                {item.icon} {item.label}
                {item.badge ? <span className="rail-badge">{item.badge}</span> : null}
              </button>
            ))}
          </div>
        </div>

        <div className="workspace-topbar">
          <div className="workspace-crumbs">
            <span className="workspace-date">{today}</span>
            <span className="eco-tag">#VIRTUALANUM #ECOLANUM #ECOPAY #ECCLESIA</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {statusMessage && (
              <div className="inline-feedback" role="status">
                <ShieldCheck size={13} /> {statusMessage}
              </div>
            )}
          </div>
        </div>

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
      </div>
    </div>
  );
}

export default App;
