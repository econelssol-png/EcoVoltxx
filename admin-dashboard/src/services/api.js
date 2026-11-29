/**
 * Admin API Service — Centralized HTTP client for SocietyCharge Admin Portal
 */

const API_BASE = import.meta.env.VITE_API_BASE || '/api';

class AdminApiService {
  constructor() {
    this.token = localStorage.getItem('sc_admin_token');
    this.refreshToken = localStorage.getItem('sc_admin_refresh_token');
  }

  setTokens(accessToken, refreshToken) {
    this.token = accessToken;
    this.refreshToken = refreshToken;
    if (accessToken) localStorage.setItem('sc_admin_token', accessToken);
    if (refreshToken) localStorage.setItem('sc_admin_refresh_token', refreshToken);
  }

  clearTokens() {
    this.token = null;
    this.refreshToken = null;
    localStorage.removeItem('sc_admin_token');
    localStorage.removeItem('sc_admin_refresh_token');
    localStorage.removeItem('sc_admin_user');
    localStorage.removeItem('sc_admin_society');
  }

  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      let res = await fetch(url, { ...options, headers });

      if (res.status === 401 && this.refreshToken && !endpoint.includes('/auth/refresh')) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          headers['Authorization'] = `Bearer ${this.token}`;
          res = await fetch(url, { ...options, headers });
        }
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        let errJson = {};
        try { errJson = JSON.parse(text); } catch {}
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }

      const text = await res.text();
      try {
        return text ? JSON.parse(text) : {};
      } catch {
        return {};
      }
    } catch (err) {
      console.error(`API Error [${options.method || 'GET'} ${endpoint}]:`, err);
      throw err;
    }
  }

  async refreshAccessToken() {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });
      if (res.ok) {
        const data = await res.json();
        this.setTokens(data.accessToken, data.refreshToken);
        return true;
      }
      this.clearTokens();
      this.onSessionExpired?.();
      return false;
    } catch {
      this.clearTokens();
      this.onSessionExpired?.();
      return false;
    }
  }

  // Set by the app: called when the session can no longer be refreshed
  onSessionExpired = null;

  // Public server info (includes demo_mode)
  async getServerInfo() {
    const res = await fetch(`${API_BASE}/health`);
    return res.ok ? res.json() : {};
  }

  // Auth
  login(email, password) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  getMe() {
    return this.request('/auth/me');
  }

  // Changes the password and keeps this session signed in with fresh tokens
  async changePassword(currentPassword, newPassword) {
    const data = await this.request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    this.setTokens(data.accessToken, data.refreshToken);
    return data;
  }

  // Super Admin Endpoints
  getSuperAdminDashboard() {
    return this.request('/admin/dashboard');
  }

  getAllSocieties() {
    return this.request('/admin/societies');
  }

  createSociety(data) {
    return this.request('/admin/societies', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getSocietyDetails(id) {
    return this.request(`/admin/societies/${id}`);
  }

  updateSociety(id, data) {
    return this.request(`/admin/societies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  assignAdmin(societyId, data) {
    return this.request(`/admin/societies/${societyId}/assign-admin`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Society Admin Endpoints
  getSocietyAnalytics(societyId) {
    return this.request(`/societies/${societyId}/analytics`);
  }

  getChargers(societyId) {
    return this.request(`/societies/${societyId}/chargers`);
  }

  createCharger(societyId, data) {
    return this.request(`/societies/${societyId}/chargers`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateCharger(societyId, chargerId, data) {
    return this.request(`/societies/${societyId}/chargers/${chargerId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  updateChargerStatus(societyId, chargerId, status) {
    return this.request(`/societies/${societyId}/chargers/${chargerId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  getResidents(societyId) {
    return this.request(`/societies/${societyId}/residents`);
  }

  updateResident(societyId, userId, data) {
    return this.request(`/societies/${societyId}/residents/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  getResidentHistory(societyId, userId) {
    return this.request(`/societies/${societyId}/residents/${userId}/history`);
  }

  getBookings(societyId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/societies/${societyId}/bookings${qs ? '?' + qs : ''}`);
  }

  getSessions(societyId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/societies/${societyId}/sessions${qs ? '?' + qs : ''}`);
  }

  getBillingSummary(societyId) {
    return this.request(`/societies/${societyId}/billing/summary`);
  }

  getTariffRules(societyId) {
    return this.request(`/societies/${societyId}/billing/tariffs`);
  }

  updateTariffRule(societyId, data) {
    return this.request(`/societies/${societyId}/billing/tariffs`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getComplaints(societyId) {
    return this.request(`/societies/${societyId}/complaints`);
  }

  updateComplaint(societyId, complaintId, data) {
    return this.request(`/societies/${societyId}/complaints/${complaintId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  broadcastNotification(data) {
    return this.request('/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Payment & Financial Endpoints
  getPaymentConfig() {
    return this.request('/payments/config');
  }

  // ── Database backups (super admin) ────────────────────
  getBackups() {
    return this.request('/admin/backups');
  }

  /**
   * Download a backup file: a fresh copy, or a nightly one by name.
   * Saves it through the browser and returns { filename, size }.
   */
  async downloadBackup(name) {
    const url = `${API_BASE}/admin/backups/download${name ? `?name=${encodeURIComponent(name)}` : ''}`;
    const get = () => fetch(url, { headers: this.token ? { Authorization: `Bearer ${this.token}` } : {} });

    let res = await get();
    if (res.status === 401 && this.refreshToken && await this.refreshAccessToken()) {
      res = await get();
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Download failed (${res.status})`);
    }

    const disposition = res.headers.get('Content-Disposition') || '';
    const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] || name || 'ecovoltx-backup.db';
    const blob = await res.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return { filename, size: blob.size };
  }

  getSocietyPayments(societyId) {
    return this.request(`/payments/society/${societyId}`);
  }

  // Bills still to collect, and payments made directly to the admin
  getDueBills(societyId) {
    return this.request(`/payments/society/${societyId}/due`);
  }

  recordPayment(societyId, data) {
    return this.request(`/payments/society/${societyId}/record`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  refundPayment(paymentId, data) {
    return this.request(`/payments/${paymentId}/refund`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Physical Charger & OCPP Integration Endpoints
  getChargerDiagnostics(societyId, chargerId) {
    return this.request(`/societies/${societyId}/chargers/${chargerId}/diagnostics`);
  }

  sendChargerCommand(societyId, chargerId, data) {
    return this.request(`/societies/${societyId}/chargers/${chargerId}/command`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getIntegrationConfig(societyId) {
    return this.request(`/societies/${societyId}/chargers/integration/config`);
  }

  updateIntegrationConfig(societyId, data) {
    return this.request(`/societies/${societyId}/chargers/integration/config`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  getIntegrationLogs(societyId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/societies/${societyId}/chargers/integration/logs${qs ? '?' + qs : ''}`);
  }

  // Subscription Endpoints
  getSubscription(societyId) {
    return this.request(`/societies/${societyId}/subscription`);
  }

  upgradeSubscription(societyId, data) {
    return this.request(`/societies/${societyId}/subscription/upgrade`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  getPlatformSubscriptions() {
    return this.request('/admin/subscriptions/platform/overview');
  }
}

export const adminApi = new AdminApiService();
export default adminApi;
