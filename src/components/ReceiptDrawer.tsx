import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Printer, ShieldCheck, X } from 'lucide-react';
import type { EcoPayPayment, Locale } from '../db/types.js';
import { TEXT } from '../i18n/strings.js';

interface Props {
  payment: EcoPayPayment | null;
  locale: Locale;
  onClose: () => void;
}

export function ReceiptDrawer({ payment, locale, onClose }: Props) {
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const t = TEXT[locale].ecopay;

  useEffect(() => {
    if (!payment) return;
    const payload = JSON.stringify({
      receipt: payment.receipt_code,
      invoice: payment.invoice_code,
      student: payment.student_name,
      amount: payment.amount,
      currency: payment.currency,
      method: payment.method,
      hash: payment.payload_hash,
      paid_at: payment.paid_at,
    });
    QRCode.toDataURL(payload, { width: 180, margin: 1 }).then(setQrUrl).catch(() => setQrUrl(''));
  }, [payment]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!payment) return null;

  const summaryText = [
    `ECOPAY DIGITAL RECEIPT: ${payment.receipt_code}`,
    `Invoice: ${payment.invoice_code} — ${payment.invoice_title}`,
    `Student: ${payment.student_name} (Parent: ${payment.parent_name})`,
    `Amount Paid: ${payment.amount.toLocaleString()} ${payment.currency} via ${payment.method}`,
    `Recorded By: ${payment.recorded_by_name}`,
    `Date: ${payment.paid_at}`,
    `SHA-256 Proof: ${payment.payload_hash}`,
  ].join('\n');

  const handleCopy = async () => {
    await navigator.clipboard.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t.receiptTitle}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} className="no-print">
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>{t.receiptTitle}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="receipt-card receipt-printable">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--emerald)' }}>ECOPAY · VIRTUALANUM</div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{payment.receipt_code}</div>
            </div>
            <span className="status-pill pill-emerald">
              <ShieldCheck size={13} /> Verified
            </span>
          </div>

          <div style={{ padding: '14px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{t.amountCol}</div>
            <div className="mono" style={{ fontSize: 28, fontWeight: 800 }}>
              {payment.amount.toLocaleString()} {payment.currency}
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              {payment.method} · {payment.invoice_code}
            </div>
          </div>

          <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '8px 10px', margin: '14px 0', fontSize: 12.5 }}>
            <dt style={{ color: 'var(--ink-muted)' }}>{t.studentCol}</dt>
            <dd style={{ margin: 0, fontWeight: 600 }}>{payment.student_name}</dd>
            <dt style={{ color: 'var(--ink-muted)' }}>Parent</dt>
            <dd style={{ margin: 0 }}>{payment.parent_name}</dd>
            <dt style={{ color: 'var(--ink-muted)' }}>Description</dt>
            <dd style={{ margin: 0 }}>{payment.invoice_title}</dd>
            <dt style={{ color: 'var(--ink-muted)' }}>Recorded by</dt>
            <dd style={{ margin: 0 }}>{payment.recorded_by_name}</dd>
            <dt style={{ color: 'var(--ink-muted)' }}>Timestamp</dt>
            <dd className="mono" style={{ margin: 0, fontSize: 11.5 }}>{new Date(payment.paid_at).toLocaleString()}</dd>
          </dl>

          {qrUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 10 }}>
              <img src={qrUrl} alt={`QR for ${payment.receipt_code}`} width={156} height={156} style={{ borderRadius: 6, border: '1px solid var(--border)' }} />
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-faint)', wordBreak: 'break-all', textAlign: 'center' }}>
                SHA-256: {payment.payload_hash.slice(0, 32)}…
              </div>
            </div>
          )}

          <div style={{ marginTop: 14, padding: '8px 10px', borderRadius: 6, background: 'var(--emerald-soft)', color: 'var(--emerald)', fontSize: 11.5 }}>
            {t.carbonNote}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }} className="no-print">
          <button type="button" className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => window.print()}>
            <Printer size={14} /> {t.printPdf}
          </button>
          <button type="button" className="btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t.copied : t.copyText}
          </button>
        </div>
      </div>
    </div>
  );
}
