import pool from '../config/db.js';

export const alertModel = {
  async create({ userId, policyId, type, title, message }) {
    const query = `
      INSERT INTO alerts (user_id, policy_id, type, title, message, is_read, is_resolved)
      VALUES ($1, $2, $3, $4, $5, false, false)
      RETURNING *;
    `;
    const { rows } = await pool.query(query, [userId, policyId, type, title, message]);
    return rows[0];
  },

  async findByUserId(userId, limit = 50, offset = 0) {
    const query = `
      SELECT a.*, p.title as policy_title, p.policy_url
      FROM alerts a
      LEFT JOIN policies p ON a.policy_id = p.id
      WHERE a.user_id = $1
      ORDER BY a.created_at DESC
      LIMIT $2 OFFSET $3;
    `;
    const { rows } = await pool.query(query, [userId, limit, offset]);
    return rows;
  },

  async markAsRead(alertId, userId, isRead = true) {
    const query = `
      UPDATE alerts
      SET is_read = $3
      WHERE id = $1 AND user_id = $2
      RETURNING *;
    `;
    const { rows } = await pool.query(query, [alertId, userId, Boolean(isRead)]);
    return rows[0] || null;
  },

  async markAsResolved(alertId, userId, isResolved = true) {
    const resolved = Boolean(isResolved);
    const query = `
      UPDATE alerts
      SET is_resolved = $3,
          is_read = CASE WHEN $3 THEN true ELSE is_read END
      WHERE id = $1 AND user_id = $2
      RETURNING *;
    `;
    const { rows } = await pool.query(query, [alertId, userId, resolved]);
    return rows[0] || null;
  },

  async markAllAsRead(userId) {
    const query = `
      UPDATE alerts
      SET is_read = true
      WHERE user_id = $1
      RETURNING id;
    `;
    const { rows } = await pool.query(query, [userId]);
    return rows.length;
  },

  async deleteResolved(userId) {
    const query = `
      DELETE FROM alerts
      WHERE user_id = $1 AND is_resolved = true
      RETURNING id;
    `;
    const { rows } = await pool.query(query, [userId]);
    return rows.length;
  },

  async delete(alertId, userId) {
    const query = `
      DELETE FROM alerts
      WHERE id = $1 AND user_id = $2
      RETURNING id;
    `;
    const { rows } = await pool.query(query, [alertId, userId]);
    return rows[0] || null;
  },

  async deleteSimulatedByUserId(userId, policyId = null) {
    const query = policyId
      ? `DELETE FROM alerts WHERE user_id = $1 AND policy_id = $2 AND type = 'simulated_drift' RETURNING id;`
      : `DELETE FROM alerts WHERE user_id = $1 AND type = 'simulated_drift' RETURNING id;`;
    const params = policyId ? [userId, policyId] : [userId];
    const { rows } = await pool.query(query, params);
    return rows.length;
  },
};

export default alertModel;
