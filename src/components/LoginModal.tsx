import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { authenticateMember } from '../db/repository.js';
import { DEMO_ACCOUNTS } from '../db/seed.js';
import type { Locale, Member } from '../db/types.js';
import { ROLE_LABELS, TEXT } from '../i18n/strings.js';

interface Props {
  db: PGlite;
  locale: Locale;
  activeUser?: Member;
  lockedMode?: boolean;
  onAuthenticated: (member: Member) => void;
  onClose?: () => void;
}

export function LoginModal({
  db,
  locale,
  activeUser,
  lockedMode = false,
  onAuthenticated,
  onClose,
}: Props) {
  const [userId, setUserId] = useState(activeUser?.user_id ?? 't.desir');
  const [password, setPassword] = useState('desir2026');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const t = TEXT[locale].auth;

  const submitCredentials = async (idToTry: string, pwToTry: string) => {
    setError('');
    setBusy(true);
    try {
      const authenticated = await authenticateMember(db, idToTry, pwToTry);
      onAuthenticated(authenticated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCredentials(userId, password);
  };

  const content = (
    <div className={lockedMode ? 'login-card panel' : 'modal-panel panel'} style={{ overflow: 'hidden' }}>
      <div className="login-split-shell">
        <div className="login-hero-col">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 9,
                  background: 'rgba(255,255,255,0.18)',
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 800,
                  fontSize: 20,
                }}
              >
                V
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.15 }}>Virtualanum</div>
                <div style={{ fontSize: 11.5, opacity: 0.85 }}>Ecolanum · EcoPay · Ecclesia</div>
              </div>
            </div>

            <div style={{ fontSize: 13.5, lineHeight: 1.5, opacity: 0.94, marginBottom: 18 }}>
              {locale === 'fr'
                ? 'Portail scolaire hors ligne avec base PostgreSQL, alertes présences, reçus EcoPay et audit SHA-256.'
                : 'Offline-capable school communication portal backed by real PostgreSQL, EcoPay QR receipts, and a SHA-256 audit ledger.'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="login-pillar">
                <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {locale === 'fr'
                    ? 'Accessibilité locale hors ligne (PostgreSQL WASM + IndexedDB)'
                    : 'Local-first offline operation (PostgreSQL WASM + IndexedDB)'}
                </span>
              </div>
              <div className="login-pillar">
                <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {locale === 'fr'
                    ? 'Traçabilité totale des présences, messages et paiements'
                    : 'Complete traceability across attendance, chats & tuition'}
                </span>
              </div>
              <div className="login-pillar">
                <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  {locale === 'fr'
                    ? 'Isolation par rôle et empreintes SHA-256 par compte'
                    : 'Role-scoped isolation with SHA-256 credential hashing'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 11, opacity: 0.8 }} className="mono">
            4 Classes · 12 Students · 22 Verified Checks
          </div>
        </div>

        <div style={{ minWidth: 0 }}>
          <div
            className="panel-header"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
          >
            <div>
              <h3 style={{ margin: 0 }}>{t.loginHeading}</h3>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 400 }}>{t.loginSub}</div>
            </div>
            {!lockedMode && onClose && (
              <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close login modal">
                <X size={14} />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} style={{ padding: 16, borderBottom: '1px solid var(--border)' }}>
            <div className="login-form-row">
              <div style={{ flex: 1, minWidth: 150 }}>
                <label htmlFor="login-user-id" className="field-label">
                  {t.userIdLabel}
                </label>
                <input
                  id="login-user-id"
                  className="input mono"
                  style={{ width: '100%' }}
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="e.g. t.desir"
                  autoComplete="username"
                />
              </div>

              <div style={{ flex: 1, minWidth: 150 }}>
                <label htmlFor="login-password" className="field-label">
                  {t.passwordLabel}
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    className="input mono"
                    style={{ width: '100%' }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                <button type="submit" className="btn btn-cobalt" disabled={busy}>
                  <KeyRound size={14} /> {t.submitBtn}
                </button>
                {!lockedMode && onClose && (
                  <button type="button" className="btn" onClick={onClose}>
                    {t.cancelBtn}
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 12px',
                  borderRadius: 6,
                  background: 'var(--crimson-soft)',
                  color: 'var(--crimson)',
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                {error}
              </div>
            )}
          </form>

          <div
            style={{
              padding: '10px 16px 6px',
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--ink-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <ShieldCheck size={14} color="var(--emerald)" />
            {t.demoDirectory}
          </div>

          <div className="table-scroll" style={{ maxHeight: 300 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.userIdLabel}</th>
                  <th>Name</th>
                  <th>Role / Assignment</th>
                  <th>{t.passwordLabel}</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {DEMO_ACCOUNTS.map((acct) => {
                  const isCurrent = activeUser?.user_id === acct.user_id && !lockedMode;
                  return (
                    <tr key={acct.user_id} style={isCurrent ? { background: 'var(--cobalt-soft)' } : undefined}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {acct.user_id}
                      </td>
                      <td>
                        <span style={{ fontWeight: 600 }}>{acct.full_name}</span>
                      </td>
                      <td>
                        <span className="eco-tag" style={{ marginRight: 6 }}>
                          {ROLE_LABELS[locale][acct.role]}
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{acct.department}</span>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {acct.password}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setUserId(acct.user_id);
                              setPassword(acct.password);
                              setError('');
                            }}
                          >
                            {t.fillBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-cobalt"
                            disabled={busy}
                            onClick={() => submitCredentials(acct.user_id, acct.password)}
                          >
                            <UserCheck size={12} /> {locale === 'fr' ? 'Entrer' : 'Login'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );

  if (lockedMode) {
    return (
      <div className="login-gate-screen">
        <div style={{ width: '100%', maxWidth: 1020 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, color: 'var(--ink-muted)', fontSize: 12.5 }}>
            <Lock size={14} /> Session signed out — authenticate with any Demo ID &amp; Password below to unlock Virtualanum Connect
          </div>
          {content}
        </div>
      </div>
    );
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.loginHeading}
      onClick={onClose}
    >
      <div style={{ width: '100%', maxWidth: 1020 }} onClick={(e) => e.stopPropagation()}>
        {content}
      </div>
    </div>
  );
}
