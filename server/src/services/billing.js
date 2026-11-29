/**
 * Billing Service
 * 
 * Generates monthly invoices from completed charging sessions.
 */

const db = require('../db/knex');

/**
 * Generate invoices for a society for a given month/year.
 * Creates one invoice per resident who had charging sessions.
 */
async function generateMonthlyInvoices(societyId, month, year) {
  // Get all completed sessions for this month that don't have an invoice yet
  const startDate = new Date(year, month - 1, 1).toISOString();
  const endDate = new Date(year, month, 0, 23, 59, 59).toISOString();

  // Residents' finished charges with something to pay. Visitors pay per
  // charge (they have no account to see an invoice), so they're left out.
  const sessions = await db('charging_sessions')
    .join('users', 'charging_sessions.user_id', 'users.id')
    .where({ 'charging_sessions.society_id': societyId, 'charging_sessions.status': 'completed' })
    .where('charging_sessions.cost', '>', 0)
    .whereNot('users.email', 'like', 'guest%@ecovoltx.public')
    .whereBetween('charging_sessions.start_time', [startDate, endDate])
    .select('charging_sessions.*');

  // Sessions already paid on their own are never billed again on the invoice
  const paidIds = new Set(
    (await db('payments')
      .whereIn('session_id', sessions.map((s) => s.id))
      .where({ status: 'success' })
      .select('session_id')).map((p) => p.session_id)
  );

  // Group sessions by user
  const userSessions = {};
  for (const session of sessions) {
    if (paidIds.has(session.id)) continue;
    if (!userSessions[session.user_id]) {
      userSessions[session.user_id] = [];
    }
    userSessions[session.user_id].push(session);
  }

  const invoices = [];

  for (const [userId, unpaidSessions] of Object.entries(userSessions)) {
    // Check if invoice already exists
    const existing = await db('invoices')
      .where({ user_id: parseInt(userId), society_id: societyId, month, year })
      .first();

    // A paid invoice is settled; charges added later that month stay payable one by one
    if (existing && existing.status === 'paid') continue;

    const userSessionList = unpaidSessions.filter((s) => !s.invoice_id || (existing && s.invoice_id === existing.id));
    if (!userSessionList.length) continue;

    const totalEnergy = userSessionList.reduce((sum, s) => sum + parseFloat(s.energy_kwh), 0);
    const totalAmount = userSessionList.reduce((sum, s) => sum + parseFloat(s.cost), 0);

    if (existing) {
      // Update existing invoice
      await db('invoices')
        .where({ id: existing.id })
        .update({
          total_energy_kwh: parseFloat(totalEnergy.toFixed(3)),
          total_amount: parseFloat(totalAmount.toFixed(2)),
          session_count: userSessionList.length,
          updated_at: db.fn.now(),
        });
      await db('charging_sessions').whereIn('id', userSessionList.map((s) => s.id)).update({ invoice_id: existing.id });
      invoices.push({ ...existing, total_energy_kwh: totalEnergy, total_amount: totalAmount });
    } else {
      // Create new invoice
      const dueDate = new Date(year, month, 15); // Due 15th of next month
      const [id] = await db('invoices').insert({
        user_id: parseInt(userId),
        society_id: societyId,
        month,
        year,
        total_energy_kwh: parseFloat(totalEnergy.toFixed(3)),
        total_amount: parseFloat(totalAmount.toFixed(2)),
        session_count: userSessionList.length,
        status: 'pending',
        due_date: dueDate.toISOString().split('T')[0],
      });
      await db('charging_sessions').whereIn('id', userSessionList.map((s) => s.id)).update({ invoice_id: id });

      invoices.push({
        id,
        user_id: parseInt(userId),
        total_energy_kwh: totalEnergy,
        total_amount: totalAmount,
        session_count: userSessionList.length,
      });
    }
  }

  return invoices;
}

/**
 * Get billing summary for a user in a society
 */
async function getUserBillingSummary(userId, societyId) {
  const invoices = await db('invoices')
    .where({ user_id: userId, society_id: societyId })
    .orderBy([{ column: 'year', order: 'desc' }, { column: 'month', order: 'desc' }])
    .select('*');

  // Get current month's active/completed sessions that may not be invoiced yet
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const currentSessions = await db('charging_sessions')
    .where({ user_id: userId, society_id: societyId })
    .where('start_time', '>=', monthStart)
    .whereIn('status', ['active', 'completed'])
    .select('*');

  const currentMonthEnergy = currentSessions.reduce((sum, s) => sum + parseFloat(s.energy_kwh), 0);
  const currentMonthCost = currentSessions.reduce((sum, s) => sum + parseFloat(s.cost), 0);

  return {
    invoices,
    currentMonth: {
      energy_kwh: parseFloat(currentMonthEnergy.toFixed(3)),
      amount: parseFloat(currentMonthCost.toFixed(2)),
      session_count: currentSessions.length,
      month: now.getMonth() + 1,
      year: now.getFullYear(),
    },
  };
}

module.exports = { generateMonthlyInvoices, getUserBillingSummary };
