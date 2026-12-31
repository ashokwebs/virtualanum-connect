import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Play, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { exportDatabaseSnapshot, getAuditChain, verifyAuditChain } from '../db/repository.js';
import { seedDatabase } from '../db/seed.js';
import { runVerificationSuite } from '../db/selfChecks.js';
import type { AuditEntry, CheckResult, LedgerVerificationResult, Locale } from '../db/types.js';
import { TEXT } from '../i18n/strings.js';

interface Props {
  db: PGlite;
  locale: Locale;
  refreshToken: number;
  ledgerStatus: LedgerVerificationResult | null;
  checks: CheckResult[];
  onChecksUpdated: (results: CheckResult[]) => void;
  onLedgerUpdated: (res: LedgerVerificationResult) => void;
  onMutate: (msg: string) => void;
}

export function VerificationView({
  db,
  locale,
  refreshToken,
  ledgerStatus,
  checks,
  onChecksUpdated,
  onLedgerUpdated,
  onMutate,
}: Props) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [tamperDemo, setTamperDemo] = useState<string>('');

  const t = TEXT[locale].verify;

  const load = useCallback(async () => {
    const list = await getAuditChain(db);
    setEntries(list);
  }, [db]);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const handleVerify = async () => {
    const res = await verifyAuditChain(db);
    onLedgerUpdated(res);
    onMutate(res.reason);
  };

  const handleSimulateTamper = async () => {
    await db.query(`UPDATE audit_chain SET payload_json = '{"tampered":true}' WHERE seq = 1;`);
    const res = await verifyAuditChain(db);
    onLedgerUpdated(res);
    setTamperDemo(
      locale === 'fr'
        ? `Altération simulée sur seq #1 : ${res.reason}. Cliquez "Réinitialiser Démo" pour restaurer.`
        : `Simulated 1-byte mutation on seq #1: ${res.reason}. Click "Reset Demo Seed" to restore.`
    );
    onMutate(res.reason);
  };

  const handleRunChecks = async () => {
    setRunning(true);
    try {
      const res = await runVerificationSuite();
      onChecksUpdated(res);
      const passed = res.filter((r) => r.passed).length;
      onMutate(`${passed}/${res.length} PostgreSQL checks passed`);
    } finally {
      setRunning(false);
    }
  };

  const handleExportJson = async () => {
    const snap = await exportDatabaseSnapshot(db);
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `virtualanum-connect-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = async () => {
    const rows = await getAuditChain(db);
    const header = 'seq,actor_role,action,table_name,record_pk,prev_hash,entry_hash,created_at';
    const body = rows
      .map((r) =>
        [r.seq, r.actor_role, r.action, r.table_name, r.record_pk, r.prev_hash, r.entry_hash, r.created_at]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `virtualanum-audit-chain-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = async () => {
    await seedDatabase(db);
    setTamperDemo('');
    const v = await verifyAuditChain(db);
    onLedgerUpdated(v);
    onMutate(locale === 'fr' ? 'Base de démonstration réinitialisée' : 'Demo database restored cleanly');
  };

  const passedCount = checks.filter((c) => c.passed).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{t.heading}</h2>
          <p>{t.sub}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={handleVerify}>
            <ShieldCheck size={14} /> {t.verifyBtn}
          </button>
          <button type="button" className="btn" onClick={handleSimulateTamper}>
            <ShieldAlert size={14} /> {t.tamperBtn}
          </button>
          <button type="button" className="btn btn-cobalt" onClick={handleRunChecks} disabled={running}>
            <Play size={14} /> {t.runChecksBtn}
          </button>
          <button type="button" className="btn" onClick={handleExportJson}>
            <Download size={14} /> {t.exportJsonBtn}
          </button>
          <button type="button" className="btn" onClick={handleExportCsv}>
            <Download size={14} /> {t.exportCsvBtn}
          </button>
          <button type="button" className="btn" onClick={handleReset}>
            <RotateCcw size={14} /> {t.resetBtn}
          </button>
        </div>
      </div>

      {(tamperDemo || (ledgerStatus && !ledgerStatus.valid)) && (
        <div
          className="dispatch-action-strip"
          style={{ background: 'var(--crimson-soft)', borderColor: 'var(--crimson)', borderLeftColor: 'var(--crimson)', color: 'var(--crimson)' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <AlertTriangle size={16} /> {tamperDemo || ledgerStatus?.reason}
          </span>
          <button type="button" className="btn btn-sm" onClick={handleReset}>
            <RotateCcw size={13} /> {t.resetBtn}
          </button>
        </div>
      )}

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-header">
          <h3>{t.checksHeading}</h3>
          <span className={`status-pill ${passedCount === checks.length ? 'pill-emerald' : 'pill-crimson'}`}>
            {passedCount}/{checks.length} Passed
          </span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Group</th>
                <th>Invariant</th>
                <th>Status</th>
                <th>Observed Proof</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((c) => (
                <tr key={c.id}>
                  <td className="mono" style={{ fontWeight: 700 }}>{c.id}</td>
                  <td>{c.group}</td>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td>
                    <span className={`status-pill ${c.passed ? 'pill-emerald' : 'pill-crimson'}`}>
                      {c.passed ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                      {c.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </td>
                  <td className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{c.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h3>{t.auditHeading}</h3>
          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            {entries.length} chained blocks
          </span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Prev Hash</th>
                <th>Entry Hash (SHA-256)</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.seq}>
                  <td className="mono" style={{ fontWeight: 700 }}>#{e.seq}</td>
                  <td>
                    <div>{e.actor_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{e.actor_role}</div>
                  </td>
                  <td className="mono" style={{ fontWeight: 600 }}>{e.action}</td>
                  <td className="mono" style={{ fontSize: 12 }}>{e.table_name}:{e.record_pk}</td>
                  <td className="mono" style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>{e.prev_hash.slice(0, 14)}…</td>
                  <td className="mono" style={{ fontSize: 11.5, color: 'var(--emerald)' }}>{e.entry_hash.slice(0, 18)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
