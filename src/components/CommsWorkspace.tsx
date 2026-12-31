import { useEffect, useState } from 'react';
import { Bell, CheckCheck, Columns2, Megaphone, MessageSquare, Pin, Receipt, Send } from 'lucide-react';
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
  onMutate: (msg: string) => void;
}

function ThreadMessagesPane({
  db,
  paneActor,
  locale,
  selectedChannel,
  selectedStudentId,
  refreshToken,
  onMutate,
  paneHeading,
  channelTitle,
}: {
  db: PGlite;
  paneActor: Member;
  locale: Locale;
  selectedChannel: string;
  selectedStudentId: number | null;
  refreshToken: number;
  onMutate: (msg: string) => void;
  paneHeading?: string;
  channelTitle: string;
}) {
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [draft, setDraft] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(false);

  const t = TEXT[locale].comms;
  const activeStudentId = selectedChannel === 'student-thread' ? selectedStudentId : null;

  useEffect(() => {
    let active = true;
    (async () => {
      const msgs = await getMessages(db, paneActor, selectedChannel, activeStudentId);
      if (active) setMessages(msgs);
    })();
    return () => {
      active = false;
    };
  }, [db, paneActor, selectedChannel, activeStudentId, refreshToken]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    try {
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
      onMutate(locale === 'fr' ? 'Message enregistré en PostgreSQL' : 'Message saved to PostgreSQL');
    } catch (err) {
      onMutate(err instanceof Error ? err.message : String(err));
    }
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

  return (
    <div className="thread-pane">
      <div className="pane-role-strip">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>
            {paneHeading ? `${paneHeading}: ${paneActor.full_name}` : channelTitle}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
            {paneHeading
              ? `${ROLE_LABELS[locale][paneActor.role]} · ${channelTitle}`
              : ROLE_LABELS[locale][paneActor.role]}
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={handleMarkRead}>
          <CheckCheck size={13} /> {t.markRead}
        </button>
      </div>

      <div className="messages-list">
        {messages.length === 0 ? (
          <div style={{ color: 'var(--ink-muted)', padding: '28px 12px', textAlign: 'center' }}>
            {t.noMessages}
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_id === paneActor.id && m.msg_type === 'text';
            const cls =
              m.msg_type === 'system_alert'
                ? 'alert'
                : m.msg_type === 'ecopay_receipt'
                ? 'receipt'
                : isMine
                ? 'is-mine'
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
                    {m.pinned && <span className="status-pill pill-cobalt">{t.pinned}</span>}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 11 }}>
                      {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>{m.read_at ? t.readReceipt : t.unread}</span>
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
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 12,
              color: 'var(--ink-muted)',
            }}
          >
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
        <button type="submit" className="btn btn-primary btn-sm" disabled={!draft.trim()}>
          <Send size={13} /> {t.send}
        </button>
      </form>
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
  const [studentId, setStudentId] = useState<number | null>(3); // Daphné Pierre
  const [channels, setChannels] = useState<Channel[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const t = TEXT[locale].comms;
  const teacher = members.find((m) => m.id === 2) ?? actor;
  const treasurer = members.find((m) => m.id === 4) ?? actor;
  const parent = members.find((m) => m.id === 6) ?? actor; // Jean-Baptiste Pierre (Daphné & Roody)
  const railActor = splitMode ? parent : actor;

  useEffect(() => {
    let active = true;
    (async () => {
      const [ch, st] = await Promise.all([
        getChannels(db, railActor),
        getStudentsForDate(db, railActor, today),
      ]);
      if (!active) return;
      setChannels(ch);
      setStudents(st);
    })();
    return () => {
      active = false;
    };
  }, [db, railActor, today, refreshToken]);

  const activeStudentId =
    channel === 'student-thread' ? studentId ?? students[0]?.id ?? null : null;

  const channelTitle =
    channel === 'student-thread'
      ? students.find((s) => s.id === activeStudentId)?.full_name ?? t.threadsHeading
      : (() => {
          const found = channels.find((c) => c.slug === channel);
          return found ? (locale === 'fr' ? found.title_fr : found.title_en) : channel;
        })();

  const handleQuickAbsent = async () => {
    try {
      setChannel('student-thread');
      setStudentId(3);
      const demoNote =
        locale === 'fr' ? 'Absence signalée en démo' : 'Unexcused absence reported in live demo';
      const res = await markAttendance(db, teacher, 3, today, 'absent', demoNote, locale);
      onMutate(
        res.alerted
          ? locale === 'fr'
            ? 'Daphné marquée absente — Alerte parent envoyée'
            : 'Daphné marked absent — Live parent alert delivered'
          : locale === 'fr'
          ? 'Présence mise à jour (aucun doublon)'
          : 'Attendance updated (no duplicate alert)'
      );
    } catch (err) {
      onMutate(err instanceof Error ? err.message : String(err));
    }
  };

  const handleQuickEcoPay = async () => {
    try {
      setChannel('student-thread');
      setStudentId(3);
      const invs = await getInvoices(db, treasurer);
      const inv = invs.find((i) => i.student_id === 3 && i.status !== 'paid');
      if (!inv) {
        onMutate(locale === 'fr' ? 'Facture Daphné déjà soldée' : 'Daphné invoice already paid');
        return;
      }
      const amt = Math.min(2500, inv.amount_due - inv.amount_paid);
      const pay = await recordEcoPayPayment(db, treasurer, inv.id, amt, 'MonCash', locale);
      onMutate(`EcoPay ${pay.receipt_code}: ${amt} ${inv.currency} recorded & sent to parent`);
    } catch (err) {
      onMutate(err instanceof Error ? err.message : String(err));
    }
  };

  const boardChannels = channels.filter((c) => c.slug !== 'student-thread');
  const threadUnread = channels.find((c) => c.slug === 'student-thread')?.unread_count ?? 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{TEXT[locale].tabs.comms}</h2>
          <p>{t.splitBannerDesc}</p>
        </div>
        <button
          type="button"
          className={`btn ${splitMode ? 'btn-cobalt' : ''}`}
          onClick={onToggleSplit}
        >
          <Columns2 size={15} /> {splitMode ? TEXT[locale].exitSplit : TEXT[locale].splitDemo}
        </button>
      </div>

      {splitMode && (
        <div className="dispatch-action-strip">
          <div>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t.splitBannerTitle}</div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{t.splitBannerDesc}</div>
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
      )}

      <div className="dispatch-shell">
        <aside className="dispatch-rail">
          <div>
            <div className="sidebar-section-title">{t.channelsHeading}</div>
            {boardChannels.map((c) => (
              <button
                key={c.slug}
                type="button"
                className={`channel-btn ${channel === c.slug ? 'active' : ''}`}
                onClick={() => {
                  setChannel(c.slug);
                  setStudentId(null);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Megaphone size={13} />
                  {locale === 'fr' ? c.title_fr : c.title_en}
                </span>
                {(c.unread_count ?? 0) > 0 && <span className="rail-badge">{c.unread_count}</span>}
              </button>
            ))}
          </div>

          <div>
            <div className="sidebar-section-title" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t.threadsHeading}</span>
              {threadUnread > 0 && <span className="rail-badge">{threadUnread}</span>}
            </div>
            {students.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`channel-btn ${
                  channel === 'student-thread' && activeStudentId === st.id ? 'active' : ''
                }`}
                onClick={() => {
                  setChannel('student-thread');
                  setStudentId(st.id);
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

        <div className={`dispatch-panes ${splitMode ? 'is-split' : ''}`}>
          {splitMode ? (
            <>
              <ThreadMessagesPane
                db={db}
                paneActor={teacher}
                locale={locale}
                selectedChannel={channel}
                selectedStudentId={activeStudentId}
                refreshToken={refreshToken}
                onMutate={onMutate}
                paneHeading={t.staffPane}
                channelTitle={channelTitle}
              />
              <ThreadMessagesPane
                db={db}
                paneActor={parent}
                locale={locale}
                selectedChannel={channel}
                selectedStudentId={activeStudentId}
                refreshToken={refreshToken}
                onMutate={onMutate}
                paneHeading={t.parentPane}
                channelTitle={channelTitle}
              />
            </>
          ) : (
            <ThreadMessagesPane
              db={db}
              paneActor={actor}
              locale={locale}
              selectedChannel={channel}
              selectedStudentId={activeStudentId}
              refreshToken={refreshToken}
              onMutate={onMutate}
              channelTitle={channelTitle}
            />
          )}
        </div>
      </div>
    </div>
  );
}
