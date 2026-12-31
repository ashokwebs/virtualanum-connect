import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  Columns2,
  Database,
  GraduationCap,
  KeyRound,
  Receipt,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import {
  getAuditChain,
  getClasses,
  getInvoices,
  getMembers,
  getStudentsForDate,
} from '../db/repository.js';
import type {
  AuditEntry,
  ClassRoom,
  EcoPayInvoice,
  Locale,
  Member,
  StudentRow,
} from '../db/types.js';

interface Props {
  db: PGlite;
  actor: Member;
  locale: Locale;
  unreadTotal: number;
  refreshToken: number;
  onNavigate: (tab: 'comms' | 'attendance' | 'ecopay' | 'sql' | 'verify') => void;
  onOpenSplitDemo: () => void;
  onOpenLogin: () => void;
}

export function OverviewDashboard({
  db,
  actor,
  locale,
  unreadTotal,
  refreshToken,
  onNavigate,
  onOpenSplitDemo,
  onOpenLogin,
}: Props) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [invoices, setInvoices] = useState<EcoPayInvoice[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [membersCount, setMembersCount] = useState(0);
  const [teacherCount, setTeacherCount] = useState(0);

  useEffect(() => {
    let active = true;
    const today = new Date().toISOString().slice(0, 10);
    Promise.all([
      getStudentsForDate(db, actor, today),
      getClasses(db, actor),
      getInvoices(db, actor),
      getAuditChain(db),
      getMembers(db),
    ]).then(([st, cls, invs, aud, mems]) => {
      if (!active) return;
      setStudents(st);
      setClasses(cls);
      setInvoices(invs);
      setAudit(aud.slice(-6).reverse());
      setMembersCount(mems.length);
      setTeacherCount(mems.filter((m) => m.role === 'teacher').length);
    });
    return () => {
      active = false;
    };
  }, [db, actor, refreshToken]);

  const markedCount = students.filter((s) => Boolean(s.today_status)).length;
  const presentCount = students.filter((s) => s.today_status === 'present').length;
  const totalCollected = invoices.reduce((sum, i) => sum + i.amount_paid, 0);
  const totalBilled = invoices.reduce((sum, i) => sum + i.amount_due, 0);
  const collectionPct = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 100;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>
            {locale === 'fr' ? 'Tableau de Bord Scolaire · Virtualanum' : 'Campus Overview Dashboard'}
          </h2>
          <p>
            {locale === 'fr'
              ? `Connecté en tant que ${actor.full_name} (${actor.department}) — base PostgreSQL synchronisée.`
              : `Signed in as ${actor.full_name} (${actor.department}) — unified PostgreSQL campus ledger.`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={onOpenLogin}>
            <KeyRound size={14} /> {locale === 'fr' ? 'Changer d’utilisateur' : 'Switch ID / Login'}
          </button>
          <button type="button" className="btn btn-cobalt" onClick={onOpenSplitDemo}>
            <Columns2 size={14} /> {locale === 'fr' ? 'Ouvrir Démo Double Écran' : 'Launch Split Live Demo'}
          </button>
        </div>
      </div>

      {/* Virtualanum 4-Tile Stat Grid */}
      <div className="overview-stats-grid">
        <div className="stat-tile stat-blue">
          <div className="stat-tile-icon">
            <GraduationCap size={20} />
          </div>
          <div>
            <div className="stat-tile-label">{locale === 'fr' ? 'Élèves (Portée)' : 'Visible Students'}</div>
            <div className="stat-tile-val mono">{students.length}</div>
            <div className="stat-tile-sub">
              {classes.length} {locale === 'fr' ? 'classes assignées' : 'classes'} · {membersCount}{' '}
              {locale === 'fr' ? 'comptes' : 'accounts'}
            </div>
          </div>
        </div>

        <div className="stat-tile stat-teal">
          <div className="stat-tile-icon">
            <Users size={20} />
          </div>
          <div>
            <div className="stat-tile-label">{locale === 'fr' ? 'Professeurs Actifs' : 'Faculty & Teachers'}</div>
            <div className="stat-tile-val mono">{teacherCount}</div>
            <div className="stat-tile-sub">
              {locale === 'fr' ? 'Identifiants SHA-256 prêts' : 'SHA-256 login credentials ready'}
            </div>
          </div>
        </div>

        <div className="stat-tile stat-emerald">
          <div className="stat-tile-icon">
            <CheckSquare size={20} />
          </div>
          <div>
            <div className="stat-tile-label">{locale === 'fr' ? 'Appel du Jour' : "Today's Roll Call"}</div>
            <div className="stat-tile-val mono">
              {presentCount}/{markedCount || students.length}
            </div>
            <div className="stat-tile-sub">
              {markedCount} {locale === 'fr' ? 'saisies enregistrées' : 'students marked today'}
            </div>
          </div>
        </div>

        <div className="stat-tile stat-amber">
          <div className="stat-tile-icon">
            <Receipt size={20} />
          </div>
          <div>
            <div className="stat-tile-label">{locale === 'fr' ? 'Recettes EcoPay' : 'EcoPay Collected'}</div>
            <div className="stat-tile-val mono">{totalCollected.toLocaleString()} HTG</div>
            <div className="stat-tile-sub">
              {collectionPct}% of {totalBilled.toLocaleString()} HTG · {unreadTotal}{' '}
              {locale === 'fr' ? 'non lus' : 'unread msgs'}
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Overview Workspace */}
      <div className="overview-grid">
        <div className="panel">
          <div className="panel-header">
            <h3>{locale === 'fr' ? 'Classes & Effectifs Actifs' : 'Active Classes & Faculty Roster'}</h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('attendance')}>
              {locale === 'fr' ? 'Ouvrir Présences' : 'Open Attendance'} <ArrowRight size={12} />
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{locale === 'fr' ? 'Classe' : 'Class'}</th>
                  <th>{locale === 'fr' ? 'Salle' : 'Room'}</th>
                  <th>{locale === 'fr' ? 'Professeur Titulaire' : 'Assigned Teacher'}</th>
                  <th className="num-right">{locale === 'fr' ? 'Élèves' : 'Students'}</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((cls) => {
                  const cnt = students.filter((s) => s.class_id === cls.id).length;
                  return (
                    <tr key={cls.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{cls.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{cls.grade_level}</div>
                      </td>
                      <td className="mono">{cls.room_code || '—'}</td>
                      <td>{cls.teacher_name}</td>
                      <td className="num-right mono" style={{ fontWeight: 700 }}>{cnt}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3>{locale === 'fr' ? 'Activité Récente & Journal Audit' : 'Recent Activity & Audit Trail'}</h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('verify')}>
              <ShieldCheck size={12} /> {locale === 'fr' ? 'Vérifier Chaîne' : 'Audit Log'}
            </button>
          </div>
          <div style={{ padding: '6px 16px 14px' }}>
            {audit.map((a) => (
              <div key={a.seq} className="activity-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    <span className="mono" style={{ color: 'var(--cobalt)', marginRight: 6 }}>
                      #{a.seq}
                    </span>
                    {a.action}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {a.actor_name ?? a.actor_role} · {a.table_name} ({a.record_pk})
                  </div>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-faint)' }}>
                  {a.entry_hash.slice(0, 10)}…
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Module Launch Bar */}
      <div className="panel" style={{ marginTop: 18, padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-muted)' }}>
            {locale === 'fr'
              ? 'Modules intégrés Virtualanum + Ecolanum + EcoPay + Ecclesia :'
              : 'Integrated Virtualanum Modules (All backed by one PostgreSQL database):'}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('comms')}>
              {locale === 'fr' ? 'Messagerie Parents–Profs' : 'Messages & Threads'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('ecopay')}>
              <Receipt size={12} /> {locale === 'fr' ? 'Factures & Reçus QR' : 'EcoPay Receipts'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('sql')}>
              <Database size={12} /> {locale === 'fr' ? 'Console PostgreSQL' : 'Live SQL Console'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
