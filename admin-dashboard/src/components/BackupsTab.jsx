import React, { useState, useEffect } from 'react';
import { DatabaseBackup, Download, RefreshCw, ShieldAlert } from 'lucide-react';
import adminApi from '../services/api';

const formatSize = (bytes) => (bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const formatDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});

const formatTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/**
 * Super admin: nightly database copies kept on the server, and downloads
 * to keep somewhere safe outside it.
 */
export default function BackupsTab({ showToast }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(null); // 'now' or a file name

  const load = async () => {
    setLoading(true);
    try {
      setInfo(await adminApi.getBackups());
    } catch (err) {
      showToast(err.message || 'Failed to load backups', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const download = async (name) => {
    setDownloading(name || 'now');
    try {
      const { filename, size } = await adminApi.downloadBackup(name);
      showToast(`Downloaded ${filename} (${formatSize(size)})`);
    } catch (err) {
      showToast(err.message || 'Download failed', 'error');
    } finally {
      setDownloading(null);
    }
  };

  const backups = info?.backups || [];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ maxWidth: '40rem' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 500, color: 'var(--text-primary)' }}>Database backups</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.6, marginTop: '4px' }}>
            Every night from 03:00 the server saves a copy of the whole database and keeps the last {info?.keep ?? 7}.
            Those copies live on the same disk as the database, so also download a copy every week and keep it
            somewhere else, such as Google Drive.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-outline btn-sm" onClick={load} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => download()}
            disabled={Boolean(downloading) || info?.enabled === false}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Download size={14} /> {downloading === 'now' ? 'Preparing' : 'Download a backup now'}
          </button>
        </div>
      </div>

      <div role="note" className="card" style={{ marginBottom: '24px', display: 'flex', gap: '12px', alignItems: 'flex-start', borderLeft: '4px solid var(--accent-amber)' }}>
        <ShieldAlert size={18} style={{ color: 'var(--accent-amber)', flexShrink: 0, marginTop: '2px' }} />
        <p style={{ fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
          A backup holds every resident's details, password hashes and payment records. Keep downloaded files private,
          and don't email or share them.
        </p>
      </div>

      {info?.enabled === false ? (
        <div className="card" style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          This server uses a hosted database, so use that host's backups instead.
        </div>
      ) : (
        <div className="card">
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nightly copy</th>
                  <th>Saved at</th>
                  <th>Size</th>
                  <th style={{ textAlign: 'right' }}>Download</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>Loading</td></tr>
                ) : backups.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--text-muted)', padding: '24px 16px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <DatabaseBackup size={16} /> No nightly copy yet. The first is saved within an hour after 03:00, or soon after the server starts if it's later than that.
                      </span>
                    </td>
                  </tr>
                ) : backups.map((b) => (
                  <tr key={b.name}>
                    <td>{formatDate(b.date)}</td>
                    <td className="mono">{formatTime(b.saved_at)}</td>
                    <td className="mono">{formatSize(b.size)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => download(b.name)}
                        disabled={Boolean(downloading)}
                        aria-label={`Download the backup from ${formatDate(b.date)}`}
                      >
                        <Download size={14} /> {downloading === b.name ? 'Downloading' : 'Download'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
