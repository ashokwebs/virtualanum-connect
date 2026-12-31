import { useEffect, useState } from 'react';
import { Bell, CheckCheck, Columns2, Megaphone, MessageSquare, Pin, Receipt, Send, Sparkles } from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import {
  getChannels,
  getInvoices,
  getMessages,
  getStudentsForDate,
  markAttendance,
  markThreadRead,
  recordEcoPayPayment,
  sendMessage,
  togglePinMessage,
} from '../db/repository.js';
import type { Channel, Locale, Member, MessageRow, StudentRow } from '../db/types.js';
import { ROLE_LABELS, TEXT } from '../i18n/strings.js';

interface Props {
  db: PGlite;
  members: Member[];
  actor: Member;
  locale: Locale;
  splitMode: boolean;
  onToggleSplit: () => void;
  refreshToken: number;
  onMutate: (toastMsg: string) => void;
}

function ThreadPane({
  db,
  paneActor,
  locale,
  selectedChannel,
  selectedStudentId,
  onSelectChannel,
  onSelectStudent,
  refreshToken,
  onMutate,
  paneTitle,
}: {
  db: PGlite;
  paneActor: Member;
  locale: Locale;
  selectedChannel: string;
  selectedStudentId: number | null;
  onSelectChannel: (slug: string) => void;
  onSelectStudent: (id: number | null) => void;
  refreshToken: number;
  onMutate: (msg: string) => void;
  paneTitle?: string;
}) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [draft, setDraft] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(false);

  const t = TEXT[locale].comms;
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    let active = true;
    (async () => {
      const [ch, st] = await Promise.all([
        getChannels(db, paneActor),
        getStudentsForDate(db, paneActor, today),
      ]);
      const effectiveStudentId =
        selectedChannel === 'student-thread' ? selectedStudentId ?? st[0]?.id ?? null : null;
      const msgs = await getMessages(db, paneActor, selectedChannel, effectiveStudentId);
      if (!active) return;
      setChannels(ch);
      setStudents(st);
      setMessages(msgs);
    })();
    return () => {
      active = false;
    };
  }, [db, paneActor, today, selectedChannel, selectedStudentId, refreshToken]);

  const activeStudentId =
    selectedChannel === 'student-thread' ? selectedStudentId ?? students[0]?.id ?? null : null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const isBoard = selectedChannel !== 'student-thread';
    const msgType = isBoard && asAnnouncement && paneActor.role !== 'parent' ? 'announcement' : 'text';
    await sendMessage(db, paneActor, {
      channelSlug: selectedChannel,
      studentId: activeStudentId,
      body: draft,
      msgType,
      pinned: false,
    });
    setDraft('');
    onMutate(locale === 'fr' ? 'Message enregistré en PostgreSQL' : 'Message persisted to PostgreSQL');
  };

  const handleMarkRead = async () => {
    const count = await markThreadRead(db, paneActor, selectedChannel, activeStudentId);
    onMutate(
      count > 0
        ? locale === 'fr'
          ? `${count} message(s) marqué(s) lu(s)`
          : `Marked ${count} message(s) read`
        : locale === 'fr'
        ? 'Aucun message non lu'
        : 'All caught up'
    );
  };

  const boardChannels = channels.filter((c) => c.slug !== 'student-thread');
  const threadUnread = channels.find((c) => c.slug === 'student-thread')?.unread_count ?? 0;

  return (
    <div className="comms-grid">
      <aside className="comms-sidebar">
        {paneTitle && (
          <div style={{ padding: '4px 8px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{paneTitle}</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {paneActor.full_name} ({ROLE_LABELS[locale][paneActor.role]})
            </div>
          </div>
        )}

        <div>
          <div className="sidebar-section-title">{t.channelsHeading}</div>
          {boardChannels.map((c) => (
            <button
              key={c.slug}
              type="button"
              className={`channel-btn ${selectedChannel === c.slug ? 'active' : ''}`}
              onClick={() => {
                onSelectChannel(c.slug);
                onSelectStudent(null);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Megaphone size={13} />
                {locale === 'fr' ? c.title_fr : c.title_en}
              </span>
              {(c.unread_count ?? 0) > 0 && <span className="tab-badge">{c.unread_count}</span>}
            </button>
          ))}
        </div>

        <div>
          <div className="sidebar-section-title" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t.threadsHeading}</span>
            {threadUnread > 0 && <span className="tab-badge">{threadUnread}</span>}
          </div>
          {students.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`channel-btn ${
                selectedChannel === 'student-thread' && activeStudentId === st.id ? 'active' : ''
              }`}
              onClick={() => {
                onSelectChannel('student-thread');
                onSelectStudent(st.id);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
                <MessageSquare size={13} style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {st.full_name}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>

      <div className="comms-main">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h3 style={{ margin: 0 }}>
              {selectedChannel === 'student-thread'
                ? students.find((s) => s.id === activeStudentId)?.full_name ?? t.threadsHeading
                : (() => {
                    const ch = channels.find((c) => c.slug === selectedChannel);
                    return ch ? (locale === 'fr' ? ch.title_fr : ch.title_en) : selectedChannel;
                  })()}
            </h3>
            <span className="eco-tag">
              {selectedChannel === 'student-thread' ? '#VIRTUALANUM' : '#ECCLESIA'}
            </span>
          </div>
          <button type="button" className="btn btn-sm" onClick={handleMarkRead}>
            <CheckCheck size={13} /> {t.markRead}
          </button>
        </div>

        <div className="messages-list">
          {messages.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', padding: '24px 8px', textAlign: 'center' }}>
              {t.noMessages}
            </div>
          ) : (
            messages.map((m) => {
              const cls =
                m.msg_type === 'system_alert'
                  ? 'alert'
                  : m.msg_type === 'ecopay_receipt'
                  ? 'receipt'
                  : m.pinned
                  ? 'pinned'
                  : '';
              return (
                <div key={m.id} className={`msg-item ${cls}`}>
                  <div className="msg-meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {m.msg_type === 'system_alert' && <Bell size={13} color="var(--amber)" />}
                      {m.msg_type === 'ecopay_receipt' && <Receipt size={13} color="var(--emerald)" />}
                      <strong style={{ color: 'var(--ink)' }}>{m.sender_name}</strong>
                      <span className="eco-tag">{ROLE_LABELS[locale][m.sender_role]}</span>
                      {m.pinned && (
                        <span className="status-pill pill-cobalt" style={{ padding: '1px 7px', fontSize: 11 }}>
                          {t.pinned}
                        </span>
                      )}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span className="mono" style={{ fontSize: 11 }}>
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span>{m.read_at ? `✓ ${t.readReceipt}` : t.unread}</span>
                      {paneActor.role !== 'parent' && selectedChannel !== 'student-thread' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '2px 7px', fontSize: 11 }}
                          onClick={async () => {
                            await togglePinMessage(db, paneActor, m.id);
                            onMutate(m.pinned ? t.unpin : t.pin);
                          }}
                        >
                          <Pin size={11} /> {m.pinned ? t.unpin : t.pin}
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="msg-body">{m.body}</div>
                </div>
              );
            })
          )}
        </div>

        <form className="composer" onSubmit={handleSend}>
          {paneActor.role !== 'parent' && selectedChannel !== 'student-thread' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
              <input
                type="checkbox"
                checked={asAnnouncement}
                onChange={(e) => setAsAnnouncement(e.target.checked)}
              />
              {locale === 'fr' ? 'Annonce' : 'Broadcast'}
            </label>
          )}
          <input
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={asAnnouncement ? t.announcementPlaceholder : t.placeholder}
          />
          <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
            <Send size={13} /> {t.send}
          </button>
        </form>
      </div>
    </div>
  );
}

export function CommsWorkspace({
  db,
  members,
  actor,
  locale,
  splitMode,
  onToggleSplit,
  refreshToken,
  onMutate,
}: Props) {
  const [channel, setChannel] = useState('student-thread');
  const [studentId, setStudentId] = useState<number | null>(3); // Daphné Pierre (parent id=6)
  const [splitChannelLeft, setSplitChannelLeft] = useState('student-thread');
  const [splitStudentLeft, setSplitStudentLeft] = useState<number | null>(3);

  const t = TEXT[locale].comms;
  const teacher = members.find((m) => m.id === 2) ?? actor;
  const treasurer = members.find((m) => m.id === 4) ?? actor;
  const parent = members.find((m) => m.id === 6) ?? actor; // Jean-Baptiste Pierre (Daphné's parent)

  const handleQuickAbsent = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      setSplitChannelLeft('student-thread');
      setSplitStudentLeft(3);
      const res = await markAttendance(db, teacher, 3, today, 'absent', 'Absence signalée en démo');
      onMutate(
        res.alerted
          ? locale === 'fr'
            ? 'Daphné marquée absente — Alerte parent envoyée en direct'
            : 'Daphné marked absent — Live parent alert delivered'
          : locale === 'fr'
          ? 'Présence mise à jour (aucun doublon envoyé)'
          : 'Attendance updated (no duplicate alert)'
      );
    } catch (err) {
      onMutate(err instanceof Error ? err.message : String(err));
    }
  };

  const handleQuickEcoPay = async () => {
    try {
      setSplitChannelLeft('student-thread');
      setSplitStudentLeft(3);
      const invs = await getInvoices(db, treasurer);
      const inv = invs.find((i) => i.student_id === 3 && i.status !== 'paid');
      if (!inv) {
        onMutate(locale === 'fr' ? 'Facture Daphné déjà soldée' : 'Daphné invoice already paid');
        return;
      }
      const amt = Math.min(2500, inv.amount_due - inv.amount_paid);
      const pay = await recordEcoPayPayment(db, treasurer, inv.id, amt, 'MonCash');
      onMutate(`EcoPay ${pay.receipt_code}: ${amt} ${inv.currency} recorded & sent to parent`);
    } catch (err) {
      onMutate(err instanceof Error ? err.message : String(err));
    }
  };

  if (splitMode) {
    return (
      <div>
        <div className="split-banner">
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color="var(--cobalt)" /> {t.splitBannerTitle}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{t.splitBannerDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleQuickAbsent}>
              <Bell size={13} /> {t.quickAbsent}
            </button>
            <button type="button" className="btn btn-sm btn-cobalt" onClick={handleQuickEcoPay}>
              <Receipt size={13} /> {t.quickPay}
            </button>
          </div>
        </div>

        <div className="split-grid">
          <ThreadPane
            db={db}
            paneActor={teacher}
            locale={locale}
            selectedChannel={splitChannelLeft}
            selectedStudentId={splitStudentLeft}
            onSelectChannel={setSplitChannelLeft}
            onSelectStudent={setSplitStudentLeft}
            refreshToken={refreshToken}
            onMutate={onMutate}
            paneTitle={t.staffPane}
          />
          <ThreadPane
            db={db}
            paneActor={parent}
            locale={locale}
            selectedChannel={splitChannelLeft}
            selectedStudentId={splitStudentLeft}
            onSelectChannel={setSplitChannelLeft}
            onSelectStudent={setSplitStudentLeft}
            refreshToken={refreshToken}
            onMutate={onMutate}
            paneTitle={t.parentPane}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{TEXT[locale].tabs.comms}</h2>
          <p>{t.splitBannerDesc}</p>
        </div>
        <button type="button" className="btn btn-cobalt" onClick={onToggleSplit}>
          <Columns2 size={15} /> {TEXT[locale].splitDemo}
        </button>
      </div>

      <ThreadPane
        db={db}
        paneActor={actor}
        locale={locale}
        selectedChannel={channel}
        selectedStudentId={studentId}
        onSelectChannel={setChannel}
        onSelectStudent={setStudentId}
        refreshToken={refreshToken}
        onMutate={onMutate}
      />
    </div>
  );
}
