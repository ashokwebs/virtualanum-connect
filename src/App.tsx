import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckSquare,
  Database,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Receipt,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { AttendanceView } from './components/AttendanceView.js';
import { CommsWorkspace } from './components/CommsWorkspace.js';
import { EcoPayView } from './components/EcoPayView.js';
import { LoginModal } from './components/LoginModal.js';
import { OverviewDashboard } from './components/OverviewDashboard.js';
import { SqlWorkbench } from './components/SqlWorkbench.js';
import { VerificationView } from './components/VerificationView.js';
import { getBrowserDb, getSyncChannel, notifyOtherTabs } from './db/client.js';
import {
  getChannels,
  getInvoices,
  getMembers,
  getStudentsForDate,
  verifyAuditChain,
} from './db/repository.js';
import { runVerificationSuite } from './db/selfChecks.js';
import type {
  CheckResult,
  EcoPayInvoice,
  LedgerVerificationResult,
  Locale,
  Member,
  StudentRow,
} from './db/types.js';
import { ROLE_LABELS, TEXT } from './i18n/strings.js';

type TabKey = 'overview' | 'comms' | 'attendance' | 'ecopay' | 'sql' | 'verify';

export function App() {
  const [db, setDb] = useState<PGlite | null>(null);
  const [bootError, setBootError] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [actorId, setActorId] = useState<number>(2);
  const [locale, setLocale] = useState<Locale>('en');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [tab, setTab] = useState<TabKey>('overview');
  const [splitMode, setSplitMode] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [ledgerStatus, setLedgerStatus] = useState<LedgerVerificationResult | null>(null);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [lockedOut, setLockedOut] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [quickStudents, setQuickStudents] = useState<StudentRow[]>([]);
  const [quickInvoices, setQuickInvoices] = useState<EcoPayInvoice[]>([]);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const showStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    let bgTimer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        const instance = await getBrowserDb();
        const [mList, auditRes] = await Promise.all([
          getMembers(instance),
          verifyAuditChain(instance),
        ]);
        if (!mounted) return;
        setDb(instance);
        setMembers(mList);
        setLedgerStatus(auditRes);

        // Defer the isolated 22-check test suite until after initial UI paint
        bgTimer = setTimeout(() => {
          runVerificationSuite()
            .then((checkRes) => {
              if (mounted) setChecks(checkRes);
            })
            .catch(() => {});
        }, 120);
      } catch (err) {
        if (mounted) setBootError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      mounted = false;
      if (bgTimer) clearTimeout(bgTimer);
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
    Promise.all([
      getChannels(db, actor),
      verifyAuditChain(db),
      getStudentsForDate(db, actor, today),
      getInvoices(db, actor),
    ]).then(([chs, auditRes, st, invs]) => {
      setUnreadTotal(chs.reduce((s, c) => s + (c.unread_count ?? 0), 0));
      setLedgerStatus(auditRes);
      setQuickStudents(st);
      setQuickInvoices(invs);
    });
  }, [db, actor, refreshToken, today]);

  const handleMutate = useCallback(
    (msg: string) => {
      setRefreshToken((n) => n + 1);
      notifyOtherTabs(msg);
      showStatus(msg);
    },
    [showStatus]
  );

  const searchHits = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ label: string; meta: string; target: TabKey }> = [];
    for (const st of quickStudents) {
      if (
        st.full_name.toLowerCase().includes(q) ||
        st.student_code.toLowerCase().includes(q) ||
        st.class_name.toLowerCase().includes(q)
      ) {
        hits.push({
          label: `${st.full_name} (${st.student_code})`,
          meta: `${st.class_name} · ${st.parent_name}`,
          target: 'attendance',
        });
      }
    }
    for (const inv of quickInvoices) {
      if (inv.invoice_code.toLowerCase().includes(q) || inv.student_name.toLowerCase().includes(q)) {
        hits.push({
          label: `${inv.invoice_code} — ${inv.student_name}`,
          meta: `${inv.amount_paid.toLocaleString()}/${inv.amount_due.toLocaleString()} ${inv.currency} (${inv.status})`,
          target: 'ecopay',
        });
      }
    }
    return hits.slice(0, 7);
  }, [globalQuery, quickStudents, quickInvoices]);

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
      <div className="shell-layout">
        <aside className="shell-rail">
          <div>
            <div className="rail-brand">
              <img src="/logo.png" alt="Virtualanum Connect" className="rail-mark-img" />
              <div className="rail-brand-text">
                <h1 className="rail-title">{t.appName}</h1>
                <div className="rail-sub">Campus Portal · Ecolanum</div>
              </div>
            </div>
            <div className="rail-group-title">Campus Portal</div>
            <div className="rail-nav">
              <div className="rail-link active">
                <span className="rail-link-inner">
                  <LayoutDashboard size={15} /> Dashboard
                </span>
              </div>
              <div className="rail-link">
                <span className="rail-link-inner">
                  <MessageSquare size={15} /> Messages
                </span>
              </div>
              <div className="rail-link">
                <span className="rail-link-inner">
                  <CheckSquare size={15} /> Attendance
                </span>
              </div>
              <div className="rail-link">
                <span className="rail-link-inner">
                  <Receipt size={15} /> EcoPay Finance
                </span>
              </div>
            </div>
          </div>
          <div className="rail-footer">
            <div className="rail-status-btn">
              <span>PostgreSQL WASM</span>
              <span className="mono" style={{ color: '#38bdf8' }}>Initializing…</span>
            </div>
          </div>
        </aside>
        <div className="workspace-col">
          <div className="workspace-topbar">
            <div className="workspace-crumbs">
              <span className="workspace-date">{today}</span>
              <span className="eco-tag mono" role="status">
                Warming PostgreSQL WASM (IndexedDB)…
              </span>
            </div>
          </div>
          <main className="main-wrap">
            <div className="page-header">
              <div>
                <h2>Campus Overview Dashboard</h2>
                <p>Virtualanum Campus Portal · Port-de-Paix · Preparing live SQL engine…</p>
              </div>
            </div>
            <div className="overview-stats-grid">
              <div className="stat-tile stat-blue">
                <div className="stat-tile-icon"><LayoutDashboard size={18} /></div>
                <div>
                  <div className="stat-tile-label">Enrolled Students</div>
                  <div className="stat-tile-val mono">12</div>
                  <div className="stat-tile-sub">4 classes · 12 accounts</div>
                </div>
              </div>
              <div className="stat-tile stat-teal">
                <div className="stat-tile-icon"><KeyRound size={18} /></div>
                <div>
                  <div className="stat-tile-label">Faculty &amp; Teachers</div>
                  <div className="stat-tile-val mono">4</div>
                  <div className="stat-tile-sub">SHA-256 credentials ready</div>
                </div>
              </div>
              <div className="stat-tile stat-emerald">
                <div className="stat-tile-icon"><CheckSquare size={18} /></div>
                <div>
                  <div className="stat-tile-label">Verification Suite</div>
                  <div className="stat-tile-val mono">22</div>
                  <div className="stat-tile-sub">PostgreSQL &amp; SHA-256 checks</div>
                </div>
              </div>
              <div className="stat-tile stat-amber">
                <div className="stat-tile-icon"><Receipt size={18} /></div>
                <div>
                  <div className="stat-tile-label">EcoPay Ledger</div>
                  <div className="stat-tile-val mono">12 Invoices</div>
                  <div className="stat-tile-sub">MonCash · NatCash · Bank · Cash</div>
                </div>
              </div>
            </div>
            <div className="panel" style={{ padding: 16 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>Campus Classes Initializing in PostgreSQL</div>
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                Grade 6A · Sciences (B-102) · Grade 12 · STEM (S-204) · Grade 8B · Humanities (B-108) · Grade 10 · Commerce (C-201)
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (lockedOut) {
    return (
      <LoginModal
        db={db}
        locale={locale}
        activeUser={actor}
        lockedMode
        onAuthenticated={(member) => {
          setActorId(member.id);
          setLockedOut(false);
          setShowLoginModal(false);
          handleMutate(`Signed in as ${member.user_id} (${member.full_name})`);
        }}
      />
    );
  }

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }>;
  }> = [
    {
      groupLabel: locale === 'fr' ? 'Portail Scolaire' : 'Campus Portal',
      items: [
        { key: 'overview', label: t.tabs.overview, icon: <LayoutDashboard size={15} /> },
        { key: 'comms', label: t.tabs.comms, icon: <MessageSquare size={15} />, badge: unreadTotal },
      ],
    },
    {
      groupLabel: locale === 'fr' ? 'Pédagogie & Finances' : 'Academics & Finance',
      items: [
        { key: 'attendance', label: t.tabs.attendance, icon: <CheckSquare size={15} /> },
        { key: 'ecopay', label: t.tabs.ecopay, icon: <Receipt size={15} /> },
      ],
    },
    {
      groupLabel: locale === 'fr' ? 'Base SQL & Audit' : 'Database & Security',
      items: [
        { key: 'sql', label: t.tabs.sql, icon: <Database size={15} /> },
        { key: 'verify', label: t.tabs.verify, icon: <ShieldCheck size={15} /> },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  return (
    <div className={`shell-layout ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      <aside className="shell-rail">
        <div>
          <div className="rail-brand">
            <img src="/logo.png" alt="Virtualanum Connect" className="rail-mark-img" />
            <div className="rail-brand-text">
              <h1 className="rail-title">{t.appName}</h1>
              <div className="rail-sub">
                {locale === 'fr' ? 'Portail Scolaire · Ecolanum' : 'Campus Portal · Ecolanum'}
              </div>
            </div>
          </div>

          <nav aria-label="Workspace sections">
            {navGroups.map((grp) => (
              <div key={grp.groupLabel}>
                <div className="rail-group-title">{grp.groupLabel}</div>
                <div className="rail-nav">
                  {grp.items.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`rail-link ${tab === item.key ? 'active' : ''}`}
                      onClick={() => setTab(item.key)}
                      title={item.label}
                    >
                      <span className="rail-link-inner">
                        {item.icon}
                        <span className="rail-hide-collapsed">{item.label}</span>
                      </span>
                      {item.badge ? <span className="rail-badge rail-hide-collapsed">{item.badge}</span> : null}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="rail-footer">
          <div className="rail-hide-collapsed">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label className="rail-field-label" htmlFor="role-select" style={{ marginBottom: 0 }}>
                {locale === 'fr' ? 'Compte actif' : 'Active Account'}
              </label>
              <span className="mono" style={{ fontSize: 11, color: '#38bdf8' }}>
                @{actor.user_id}
              </span>
            </div>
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

          <div className="rail-status-list rail-hide-collapsed">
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
                <span className="mono" style={{ color: '#38bdf8' }}>
                  {passedChecks}/{checks.length}
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            className="rail-signout-btn"
            onClick={() => setLockedOut(true)}
            title={t.auth.lockBtn}
          >
            <LogOut size={14} />
            <span className="rail-hide-collapsed">{t.auth.lockBtn}</span>
          </button>
        </div>
      </aside>

      <div className="workspace-col">
        <div className="mobile-nav">
          <div className="mobile-nav-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img
                src="/logo.png"
                alt="Virtualanum Connect"
                className="rail-mark-img"
                style={{ width: 28, height: 28, borderRadius: 6 }}
              />
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16 }}>
                {t.appName}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="rail-util-btn"
                onClick={() => setShowLoginModal(true)}
                aria-label="Open ID Login"
              >
                <KeyRound size={12} />
              </button>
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
            {allNavItems.map((item) => (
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
          <div className="workspace-crumbs" style={{ flex: '1 1 320px' }}>
            <button
              type="button"
              className="btn btn-sm desktop-only-control"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label="Toggle Sidebar"
              title="Collapse / expand sidebar"
            >
              <Menu size={15} />
            </button>

            <div className="top-search-wrap">
              <div className="top-search-pill">
                <Search size={13} color="var(--ink-muted)" />
                <input
                  type="search"
                  placeholder={locale === 'fr' ? 'Rechercher élève, facture, classe...' : 'Search students, classes, invoices...'}
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  aria-label="Global quick search"
                />
              </div>
              {searchHits.length > 0 && (
                <div className="top-search-dropdown">
                  {searchHits.map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      className="top-search-hit"
                      onClick={() => {
                        setTab(h.target);
                        setGlobalQuery('');
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{h.label}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{h.meta}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span className="workspace-date">{today}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {statusMessage && (
              <div className="inline-feedback" role="status">
                <ShieldCheck size={13} /> {statusMessage}
              </div>
            )}

            <button
              type="button"
              className="icon-bell-btn"
              onClick={() => setTab('comms')}
              aria-label="Unread notifications"
              title="View unread alerts & messages"
            >
              <Bell size={15} />
              {unreadTotal > 0 && <span className="icon-bell-badge">{unreadTotal}</span>}
            </button>

            <button type="button" className="btn btn-sm" onClick={() => setShowLoginModal(true)}>
              <KeyRound size={13} /> @{actor.user_id} · {t.auth.signInBtn}
            </button>

            <button
              type="button"
              className="btn btn-sm desktop-only-control"
              onClick={() => setLocale((l) => (l === 'en' ? 'fr' : 'en'))}
              aria-label="Toggle Language"
            >
              <Globe size={13} /> {locale.toUpperCase()}
            </button>

            <button
              type="button"
              className="btn btn-sm desktop-only-control"
              onClick={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
            </button>
          </div>
        </div>

        <main className="main-wrap">
          {tab === 'overview' && (
            <OverviewDashboard
              db={db}
              actor={actor}
              locale={locale}
              unreadTotal={unreadTotal}
              refreshToken={refreshToken}
              onNavigate={(target) => setTab(target)}
              onOpenSplitDemo={() => {
                setSplitMode(true);
                setTab('comms');
              }}
              onOpenLogin={() => setShowLoginModal(true)}
            />
          )}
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

      {showLoginModal && (
        <LoginModal
          db={db}
          locale={locale}
          activeUser={actor}
          onClose={() => setShowLoginModal(false)}
          onAuthenticated={(member) => {
            setActorId(member.id);
            setShowLoginModal(false);
            handleMutate(
              locale === 'fr'
                ? `Connecté : ${member.user_id} (${member.full_name})`
                : `Signed in as ${member.user_id} (${member.full_name})`
            );
          }}
        />
      )}
    </div>
  );
}

export default App;
