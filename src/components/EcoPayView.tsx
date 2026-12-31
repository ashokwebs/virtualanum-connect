import { useCallback, useEffect, useState } from 'react';
import { QrCode, Search, Wallet } from 'lucide-react';
import type { PGlite } from '@electric-sql/pglite';
import { getInvoices, getPayments, recordEcoPayPayment } from '../db/repository.js';
import type { EcoPayInvoice, EcoPayPayment, Locale, Member, PaymentMethod } from '../db/types.js';
import { TEXT } from '../i18n/strings.js';
import { ReceiptDrawer } from './ReceiptDrawer.js';

interface Props {
  db: PGlite;
  actor: Member;
  locale: Locale;
  refreshToken: number;
  onMutate: (msg: string) => void;
}

export function EcoPayView({ db, actor, locale, refreshToken, onMutate }: Props) {
  const [invoices, setInvoices] = useState<EcoPayInvoice[]>([]);
  const [payments, setPayments] = useState<EcoPayPayment[]>([]);
  const [payingInvoice, setPayingInvoice] = useState<EcoPayInvoice | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('MonCash');
  const [activeReceipt, setActiveReceipt] = useState<EcoPayPayment | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'partial' | 'paid'>('all');

  const t = TEXT[locale].ecopay;
  const canCollect = actor.role === 'director' || actor.role === 'treasurer';

  const load = useCallback(async () => {
    const [invs, pays] = await Promise.all([getInvoices(db, actor), getPayments(db, actor)]);
    setInvoices(invs);
    setPayments(pays);
  }, [db, actor]);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const totalBilled = invoices.reduce((s, i) => s + i.amount_due, 0);
  const totalPaid = invoices.reduce((s, i) => s + i.amount_paid, 0);
  const totalDue = totalBilled - totalPaid;

  const openPay = (inv: EcoPayInvoice) => {
    setError('');
    setPayingInvoice(inv);
    setPayAmount(inv.amount_due - inv.amount_paid);
    setPayMethod('MonCash');
  };

  const handleConfirmPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setError('');
    try {
      const payment = await recordEcoPayPayment(db, actor, payingInvoice.id, payAmount, payMethod, locale);
      setPayingInvoice(null);
      setActiveReceipt(payment);
      onMutate(`EcoPay ${payment.receipt_code}: ${payment.amount.toLocaleString()} ${payment.currency}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{t.heading}</h2>
          <p>{t.sub}</p>
        </div>
      </div>

      <div className="ledger-summary-bar">
        <div className="summary-cell">
          <div className="summary-label">{t.totalBilled}</div>
          <div className="summary-val mono">{totalBilled.toLocaleString()} HTG</div>
        </div>
        <div className="summary-cell">
          <div className="summary-label">{t.totalCollected}</div>
          <div className="summary-val mono" style={{ color: 'var(--emerald)' }}>
            {totalPaid.toLocaleString()} HTG
          </div>
        </div>
        <div className="summary-cell">
          <div className="summary-label">{t.outstanding}</div>
          <div className="summary-val mono" style={{ color: totalDue > 0 ? 'var(--amber)' : 'var(--emerald)' }}>
            {totalDue.toLocaleString()} HTG
          </div>
        </div>
      </div>

      {payingInvoice && (
        <div className="panel" style={{ marginBottom: 16, borderColor: 'var(--emerald)' }}>
          <div className="panel-header">
            <h3>
              {t.recordPayment} — {payingInvoice.invoice_code} ({payingInvoice.student_name})
            </h3>
          </div>
          <form
            onSubmit={handleConfirmPay}
            style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              {t.payAmountLabel} ({payingInvoice.currency})
              <input
                type="number"
                className="input mono"
                min={1}
                max={payingInvoice.amount_due - payingInvoice.amount_paid}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                required
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              {t.methodLabel}
              <select
                className="select"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              >
                <option value="MonCash">MonCash</option>
                <option value="NatCash">NatCash</option>
                <option value="Bank">Bank Transfer</option>
                <option value="Cash">Cash</option>
              </select>
            </label>
            <button type="submit" className="btn btn-primary">
              <Wallet size={14} /> {t.confirmPay}
            </button>
            <button type="button" className="btn" onClick={() => setPayingInvoice(null)}>
              {t.cancel}
            </button>
            {error && <div style={{ color: 'var(--crimson)', fontWeight: 600, width: '100%' }}>{error}</div>}
          </form>
        </div>
      )}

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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'partial' | 'paid')}
            aria-label="Filter invoices by status"
          >
            <option value="all">{t.allStatuses}</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-header">
          <h3>{t.invoicesTitle}</h3>
          <span className="eco-tag">#ECOPAY</span>
        </div>
        <div className="table-scroll" role="region" aria-label={t.invoicesTitle} tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.invoiceCol}</th>
                <th>{t.studentCol}</th>
                <th>Description</th>
                <th className="num-right">{t.amountCol}</th>
                <th className="num-right">{t.paidCol}</th>
                <th className="num-right">{t.balanceCol}</th>
                <th>{t.statusCol}</th>
                {canCollect && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {invoices
                .filter((inv) => {
                  if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    inv.invoice_code.toLowerCase().includes(q) ||
                    inv.student_name.toLowerCase().includes(q) ||
                    inv.parent_name.toLowerCase().includes(q) ||
                    inv.title.toLowerCase().includes(q)
                  );
                })
                .map((inv) => {
                const balance = inv.amount_due - inv.amount_paid;
                const pill =
                  inv.status === 'paid' ? 'pill-emerald' : inv.status === 'partial' ? 'pill-amber' : 'pill-crimson';
                return (
                  <tr key={inv.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{inv.invoice_code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{inv.student_name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {inv.class_name} · {inv.parent_name}
                      </div>
                    </td>
                    <td>{inv.title}</td>
                    <td className="num-right mono">{inv.amount_due.toLocaleString()} {inv.currency}</td>
                    <td className="num-right mono">{inv.amount_paid.toLocaleString()} {inv.currency}</td>
                    <td className="num-right mono" style={{ fontWeight: 700 }}>{balance.toLocaleString()} {inv.currency}</td>
                    <td>
                      <span className={`status-pill ${pill}`}>{inv.status}</span>
                    </td>
                    {canCollect && (
                      <td>
                        {balance > 0 ? (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => openPay(inv)}>
                            <Wallet size={12} /> {t.recordPayment}
                          </button>
                        ) : (
                          <span style={{ color: 'var(--ink-faint)', fontSize: 12 }}>—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h3>{t.paymentsTitle}</h3>
          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{payments.length} receipts</span>
        </div>
        <div className="table-scroll" role="region" aria-label={t.paymentsTitle} tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Receipt</th>
                <th>{t.studentCol}</th>
                <th>{t.methodLabel}</th>
                <th className="num-right">{t.amountCol}</th>
                <th>SHA-256 Proof</th>
                <th>QR</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="mono" style={{ fontWeight: 700 }}>{p.receipt_code}</td>
                  <td>
                    <div>{p.student_name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{p.invoice_code}</div>
                  </td>
                  <td>{p.method}</td>
                  <td className="num-right mono" style={{ fontWeight: 700, color: 'var(--emerald)' }}>
                    {p.amount.toLocaleString()} {p.currency}
                  </td>
                  <td className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {p.payload_hash.slice(0, 16)}…
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm" onClick={() => setActiveReceipt(p)}>
                      <QrCode size={13} /> {t.viewReceipt}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ReceiptDrawer payment={activeReceipt} locale={locale} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
