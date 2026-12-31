import { useCallback, useEffect, useState } from 'react';
import { Database, Play } from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { getTableCounts, runReadOnlySql, type SqlQueryResult } from '../db/repository.js';
import type { Locale } from '../db/types.js';
import { TEXT } from '../i18n/strings.js';

interface Props {
  db: PGlite;
  locale: Locale;
  refreshToken: number;
}

const PRESETS: { labelEn: string; labelFr: string; sql: string }[] = [
  {
    labelEn: 'Student Balances + Attendance Join',
    labelFr: 'Soldes Élèves + Présences (JOIN)',
    sql: `SELECT
  v.student_code,
  v.student_name,
  v.class_name,
  v.balance_due AS balance_htg,
  COUNT(a.id) FILTER (WHERE a.status = 'absent') AS absences,
  COUNT(a.id) FILTER (WHERE a.status = 'late') AS lates
FROM v_student_ledger v
LEFT JOIN attendance a ON a.student_id = v.student_id
GROUP BY v.student_code, v.student_name, v.class_name, v.balance_due
ORDER BY v.balance_due DESC, absences DESC;`,
  },
  {
    labelEn: 'Unread Messages by Channel',
    labelFr: 'Messages non lus par canal',
    sql: `SELECT
  c.slug,
  c.category,
  COUNT(m.id) AS total_messages,
  COUNT(m.id) FILTER (WHERE m.read_at IS NULL) AS unread_messages
FROM channels c
LEFT JOIN messages m ON m.channel_slug = c.slug
GROUP BY c.slug, c.category
ORDER BY unread_messages DESC, total_messages DESC;`,
  },
  {
    labelEn: 'EcoPay Revenue by Method',
    labelFr: 'Revenus EcoPay par méthode',
    sql: `SELECT
  method,
  COUNT(*) AS receipts,
  SUM(amount) AS total_htg
FROM ecopay_payments
GROUP BY method
ORDER BY total_htg DESC;`,
  },
  {
    labelEn: 'Latest SHA-256 Audit Chain',
    labelFr: 'Derniers maillons Audit SHA-256',
    sql: `SELECT
  seq,
  actor_role,
  action,
  table_name,
  record_pk,
  LEFT(entry_hash, 18) || '...' AS entry_hash
FROM audit_chain
ORDER BY seq DESC
LIMIT 12;`,
  },
  {
    labelEn: 'PostgreSQL Version & Schema',
    labelFr: 'Version PostgreSQL & Schéma',
    sql: `SELECT table_name, table_type
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_type, table_name;`,
  },
];

export function SqlWorkbench({ db, locale, refreshToken }: Props) {
  const [sql, setSql] = useState(PRESETS[0].sql);
  const [result, setResult] = useState<SqlQueryResult | null>(null);
  const [error, setError] = useState('');
  const [counts, setCounts] = useState<{ table: string; rows: number }[]>([]);

  const t = TEXT[locale].sql;

  const exec = useCallback(
    async (queryText: string) => {
      setError('');
      try {
        const res = await runReadOnlySql(db, queryText);
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [db]
  );

  useEffect(() => {
    getTableCounts(db).then(setCounts);
  }, [db, refreshToken]);

  useEffect(() => {
    exec(PRESETS[0].sql);
  }, [exec]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{t.heading}</h2>
          <p>{t.sub}</p>
        </div>
        <span className="eco-tag mono">PostgreSQL WASM · IndexedDB</span>
      </div>

      <div className="sql-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div className="panel" style={{ padding: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-muted)', marginBottom: 8 }}>
              {t.presetsLabel}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {PRESETS.map((p) => (
                <button
                  key={p.labelEn}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSql(p.sql);
                    exec(p.sql);
                  }}
                >
                  {locale === 'fr' ? p.labelFr : p.labelEn}
                </button>
              ))}
            </div>

            <textarea
              className="sql-editor"
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  exec(sql);
                }
              }}
              aria-label="PostgreSQL query input"
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {result ? `${result.rowCount} rows · ${t.execTime}: ${result.elapsedMs}ms` : ''}
              </span>
              <button type="button" className="btn btn-cobalt" onClick={() => exec(sql)}>
                <Play size={13} /> {t.runQuery}
              </button>
            </div>

            {error && (
              <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: 'var(--crimson-soft)', color: 'var(--crimson)', fontWeight: 600 }}>
                {error}
              </div>
            )}
          </div>

          {result && (
            <div className="panel">
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      {result.columns.map((col) => (
                        <th key={col} className="mono">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.length === 0 ? (
                      <tr>
                        <td colSpan={Math.max(1, result.columns.length)} style={{ color: 'var(--ink-muted)' }}>
                          0 rows returned
                        </td>
                      </tr>
                    ) : (
                      result.rows.map((row, idx) => (
                        <tr key={idx}>
                          {result.columns.map((col) => (
                            <td key={col} className="mono" style={{ fontSize: 12 }}>
                              {row[col] === null || row[col] === undefined ? 'NULL' : String(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <aside className="panel" style={{ alignSelf: 'start' }}>
          <div className="panel-header">
            <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Database size={14} /> {t.schemaTitle}
            </h3>
          </div>
          <div style={{ padding: 8 }}>
            {counts.map((c) => (
              <button
                key={c.table}
                type="button"
                className="channel-btn"
                onClick={() => {
                  const q = `SELECT * FROM ${c.table} LIMIT 25;`;
                  setSql(q);
                  exec(q);
                }}
              >
                <span className="mono" style={{ fontSize: 12.5 }}>{c.table}</span>
                <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {c.rows} {t.rowsLabel}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
