/**
 * Link each charging session to the monthly invoice that bills it.
 *
 * Sessions can be paid one by one or on the monthly invoice. With the link:
 * - an invoice only includes sessions not already paid on their own,
 * - a session on an invoice can't also be paid on its own,
 * - paying the invoice marks its sessions as paid.
 */

exports.up = async function (knex) {
  const hasColumn = await knex.schema.hasColumn('charging_sessions', 'invoice_id');
  if (!hasColumn) {
    await knex.schema.alterTable('charging_sessions', (t) => {
      t.integer('invoice_id').unsigned().nullable().references('id').inTable('invoices').onDelete('SET NULL');
      t.index(['invoice_id']);
    });
  }
};

exports.down = async function (knex) {
  const hasColumn = await knex.schema.hasColumn('charging_sessions', 'invoice_id');
  if (hasColumn) {
    await knex.schema.alterTable('charging_sessions', (t) => {
      t.dropIndex(['invoice_id']);
      t.dropColumn('invoice_id');
    });
  }
};
