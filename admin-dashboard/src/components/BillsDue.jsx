import React, { useState, useEffect } from 'react';
import { Banknote, X } from 'lucide-react';
import adminApi from '../services/api';

const METHODS = [
  ['cash', 'Cash'],
  ['upi', 'UPI to the society'],
  ['bank_transfer', 'Bank transfer'],
  ['cheque', 'Cheque'],
];

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/**
 * Bills a society still has to collect, with a way to record payments made
 * directly to the admin (cash, UPI to the society, bank transfer, cheque).
 */
export default function BillsDue({ societyId, showToast, refreshKey, onRecorded }) {
  const [data, setData] = useState(null);
  const [recording, setRecording] = useState(null); // the bill being recorded

  const load = async () => {
    try {
      setData(await adminApi.getDueBills(societyId));
    } catch (err) {
      showToast(err.message || 'Failed to load bills due', 'error');
    }
  };

  useEffect(() => { load(); }, [societyId, refreshKey]);

  const bills = data?.bills || [];

  return (
    <div className="card" style={{ marginBottom: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div>
          <h4 style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-primary)' }}>Bills due</h4>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '2px' }}>
            When someone pays you directly in cash, by UPI to the society, by bank transfer or by cheque, record it here so their bill shows as paid.
          </p>
        </div>
        {bills.length > 0 && (
          <span className="mono" style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
            {rupees(data.total_due)} due
          </span>
        )}
      </div>

      {!data ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading</p>
      ) : bills.length === 0 ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Nothing is due. Every finished charge and invoice is paid.</p>
      ) : (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Who</th>
                <th>Bill</th>
                <th>Amount</th>
                <th style={{ textAlign: 'right' }}>Payment</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={`${b.type}-${b.id}`}>
                  <td>
                    <div style={{ color: 'var(--text-primary)' }}>{b.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {b.is_visitor ? `Visitor${b.phone ? `, ${b.phone}` : ''}` : (b.flat_number ? `Flat ${b.flat_number}` : 'Resident')}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{b.description}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {b.type === 'invoice' ? `Due ${shortDate(b.date)}` : shortDate(b.date)}
                    </div>
                  </td>
                  <td className="mono" style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>{rupees(b.amount)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-outline btn-sm" onClick={() => setRecording(b)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                      <Banknote size={14} /> Record payment
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {recording && (
        <RecordPaymentModal
          bill={recording}
          societyId={societyId}
          onClose={() => setRecording(null)}
          onDone={(payment) => {
            setRecording(null);
            showToast(`Recorded ${rupees(payment.amount)} from ${recording.name}`);
            load();
            onRecorded?.();
          }}
        />
      )}
    </div>
  );
}

function RecordPaymentModal({ bill, societyId, onClose, onDone }) {
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { payment } = await adminApi.recordPayment(societyId, { type: bill.type, id: bill.id, method, reference, note });
      onDone(payment);
    } catch (err) {
      setError(err.message || 'Failed to record the payment');
      setBusy(false);
    }
  };

  const needsReference = method !== 'cash';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="record-payment-title">
        <div className="modal-header">
          <h3 id="record-payment-title">Record payment</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>

        <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px 14px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ color: 'var(--text-primary)' }}>{bill.name}</span>
            <span className="mono" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{rupees(bill.amount)}</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>{bill.description}</div>
        </div>

        {error && (
          <div role="alert" style={{ background: 'rgba(229, 72, 77, 0.12)', border: '1px solid rgba(229, 72, 77, 0.32)', color: '#f2a3a5', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <form onSubmit={submit}>
          <div className="form-group">
            <label className="form-label" htmlFor="rp-method">How they paid</label>
            <select id="rp-method" className="form-input" value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="rp-reference">
              {method === 'cheque' ? 'Cheque number' : 'Reference'}{needsReference ? '' : ' (optional)'}
            </label>
            <input
              id="rp-reference"
              className="form-input mono"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              maxLength={100}
              required={needsReference}
              placeholder={method === 'upi' ? 'UPI transaction ID' : method === 'bank_transfer' ? 'Bank reference (UTR)' : ''}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="rp-note">Note (optional)</label>
            <input id="rp-note" className="form-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} />
          </div>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            The full {rupees(bill.amount)} is marked as paid and the payer sees it in the app. Record it only once you've received the money.
          </p>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Recording' : `Record ${rupees(bill.amount)} as paid`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
