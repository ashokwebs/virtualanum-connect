import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Search, XCircle } from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { getClasses, getStudentsForDate, markAttendance } from '../db/repository.js';
import type { AttendanceStatus, ClassRoom, Locale, Member, StudentRow } from '../db/types.js';
import { TEXT } from '../i18n/strings.js';

interface Props {
  db: PGlite;
  actor: Member;
  locale: Locale;
  refreshToken: number;
  onMutate: (msg: string) => void;
}

export function AttendanceView({ db, actor, locale, refreshToken, onMutate }: Props) {
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [classId, setClassId] = useState<number | undefined>(undefined);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [search, setSearch] = useState('');

  const t = TEXT[locale].attendance;
  const canEdit = actor.role === 'director' || actor.role === 'teacher';

  const load = useCallback(async () => {
    const [cls, rows] = await Promise.all([
      getClasses(db, actor),
      getStudentsForDate(db, actor, attDate, classId),
    ]);
    setClasses(cls);
    setStudents(rows);
  }, [db, actor, attDate, classId]);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const handleChoose = async (st: StudentRow, status: AttendanceStatus) => {
    const note = notes[st.id] ?? st.today_note ?? '';
    const res = await markAttendance(db, actor, st.id, attDate, status, note, locale);
    if (res.alerted) {
      onMutate(
        locale === 'fr'
          ? `${st.full_name}: ${status} — alerte parent envoyée`
          : `${st.full_name}: ${status} — parent alert sent`
      );
    } else if (res.corrected) {
      onMutate(
        locale === 'fr'
          ? `${st.full_name}: correction envoyée au parent`
          : `${st.full_name}: correction sent to parent`
      );
    } else {
      onMutate(`${st.full_name}: ${status}`);
    }
  };

  const handleMarkAllPresent = async () => {
    for (const st of filteredStudents) {
      if (!st.today_status) {
        await markAttendance(db, actor, st.id, attDate, 'present', '', locale);
      }
    }
    onMutate(locale === 'fr' ? 'Tous les élèves non saisis marqués présents' : 'All unmarked students marked present');
  };

  const q = search.trim().toLowerCase();
  const filteredStudents = q
    ? students.filter(
        (s) =>
          s.full_name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          s.parent_name.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q) ||
          s.emergency_note.toLowerCase().includes(q)
      )
    : students;

  const counts = {
    present: filteredStudents.filter((s) => s.today_status === 'present').length,
    late: filteredStudents.filter((s) => s.today_status === 'late').length,
    absent: filteredStudents.filter((s) => s.today_status === 'absent').length,
    unmarked: filteredStudents.filter((s) => !s.today_status).length,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{t.heading}</h2>
          <p>{t.sub}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            {t.dateLabel}
            <input
              type="date"
              className="input mono"
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
            />
          </label>
          <select
            className="select"
            value={classId ?? ''}
            onChange={(e) => setClassId(e.target.value ? Number(e.target.value) : undefined)}
            aria-label={t.classLabel}
          >
            <option value="">{t.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {canEdit && (
            <button type="button" className="btn btn-primary" onClick={handleMarkAllPresent}>
              <CheckCircle2 size={14} /> {t.markAllPresent}
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <div className="dispatch-action-strip" style={{ marginBottom: 14 }}>
          <span>{t.readOnlyNotice}</span>
        </div>
      )}

      <div className="ledger-summary-bar">
        <div className="summary-cell">
          <div className="summary-label">{t.present}</div>
          <div className="summary-val mono" style={{ color: 'var(--emerald)' }}>{counts.present}</div>
        </div>
        <div className="summary-cell">
          <div className="summary-label">{t.late}</div>
          <div className="summary-val mono" style={{ color: 'var(--amber)' }}>{counts.late}</div>
        </div>
        <div className="summary-cell">
          <div className="summary-label">{t.absent}</div>
          <div className="summary-val mono" style={{ color: 'var(--crimson)' }}>{counts.absent}</div>
        </div>
        <div className="summary-cell">
          <div className="summary-label">{t.unmarked}</div>
          <div className="summary-val mono">{counts.unmarked}</div>
        </div>
      </div>

      <div className="toolbar-filter-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 260px', maxWidth: 420 }}>
          <Search size={15} color="var(--ink-muted)" />
          <input
            type="search"
            className="input"
            style={{ width: '100%' }}
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t.searchPlaceholder}
          />
        </div>
        <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          {filteredStudents.length} / {students.length} students
        </span>
      </div>

      <div className="panel">
        <div className="table-scroll" role="region" aria-label={t.heading} tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.student}</th>
                <th>{t.classCol}</th>
                <th>{t.parentCol}</th>
                <th>{t.statusCol}</th>
                <th>{t.noteCol}</th>
                {canEdit && <th>{t.actionsCol}</th>}
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((st) => {
                const pillCls =
                  st.today_status === 'present'
                    ? 'pill-emerald'
                    : st.today_status === 'late'
                    ? 'pill-amber'
                    : st.today_status === 'absent'
                    ? 'pill-crimson'
                    : 'pill-cobalt';
                return (
                  <tr key={st.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700 }}>{st.full_name}</span>
                        {st.enrollment_status === 'scholarship' && (
                          <span className="eco-tag" style={{ fontSize: 10.5 }}>SCHOLAR</span>
                        )}
                        {st.enrollment_status === 'review' && (
                          <span className="status-pill pill-amber" style={{ fontSize: 10.5, padding: '1px 6px' }}>REVIEW</span>
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{st.student_code}</div>
                      {st.emergency_note && (
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>{st.emergency_note}</div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{st.class_name}</div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {st.grade_level}{st.room_code ? ` · ${st.room_code}` : ''}
                      </div>
                    </td>
                    <td>
                      <div>
                        {st.parent_name}{' '}
                        <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>({st.guardian_relation})</span>
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{st.parent_phone}</div>
                    </td>
                    <td>
                      <span className={`status-pill ${pillCls}`}>
                        {(st.today_status === 'late' || st.today_status === 'absent') && <Bell size={11} />}
                        {st.today_status ? t[st.today_status] : t.unmarked}
                      </span>
                    </td>
                    <td>
                      {canEdit ? (
                        <input
                          className="input"
                          style={{ width: '100%', minWidth: 160, padding: '5px 8px', fontSize: 12 }}
                          placeholder={t.notePlaceholder}
                          value={notes[st.id] ?? st.today_note}
                          onChange={(e) => setNotes({ ...notes, [st.id]: e.target.value })}
                        />
                      ) : (
                        <span style={{ color: 'var(--ink-muted)' }}>{st.today_note || '—'}</span>
                      )}
                    </td>
                    {canEdit && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className={`btn btn-sm ${st.today_status === 'present' ? 'btn-primary' : ''}`}
                            onClick={() => handleChoose(st, 'present')}
                          >
                            <CheckCircle2 size={12} /> {t.present}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={
                              st.today_status === 'late'
                                ? { background: 'var(--amber-soft)', color: 'var(--amber)', borderColor: 'var(--amber)' }
                                : undefined
                            }
                            onClick={() => handleChoose(st, 'late')}
                          >
                            <Clock size={12} /> {t.late}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={
                              st.today_status === 'absent'
                                ? { background: 'var(--crimson-soft)', color: 'var(--crimson)', borderColor: 'var(--crimson)' }
                                : undefined
                            }
                            onClick={() => handleChoose(st, 'absent')}
                          >
                            <XCircle size={12} /> {t.absent}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
