import pool from '../config/db.js';

export const bookmarkModel = {
  async create({ userId, policyId, title, url }) {
    const query = `
      INSERT INTO bookmarks (user_id, policy_id, title, url)
      VALUES ($1, $2, $3, $4)
      RETURNING id, user_id, policy_id, title, url, created_at;
    `;
    const { rows } = await pool.query(query, [userId, policyId, title, url]);
    return rows[0];
  },

  async findByUserId(userId) {
    const query = `
      SELECT b.id, b.user_id, b.policy_id, b.title, b.url, b.created_at,
             p.monitoring_enabled, p.source_type,
             pv.version_number,
             pa.overall_score, pa.risk_level, pa.summary
      FROM bookmarks b
      JOIN policies p ON b.policy_id = p.id
      LEFT JOIN policy_versions pv ON p.current_version_id = pv.id
      LEFT JOIN policy_analysis pa ON pa.policy_version_id = pv.id
      WHERE b.user_id = $1
      ORDER BY b.created_at DESC;
    `;
    const { rows } = await pool.query(query, [userId]);
    return rows;
  },

  async findByUserAndPolicy(userId, policyId) {
    const query = `
      SELECT id, user_id, policy_id, title, url, created_at
      FROM bookmarks
      WHERE user_id = $1 AND policy_id = $2;
    `;
    const { rows } = await pool.query(query, [userId, policyId]);
    return rows[0] || null;
  },

  async delete(idOrPolicyId, userId) {
    const query = `
      DELETE FROM bookmarks
      WHERE (id = $1 OR policy_id = $1) AND user_id = $2
      RETURNING id, policy_id;
    `;
    const { rows } = await pool.query(query, [idOrPolicyId, userId]);
    return rows[0] || null;
  },
};

export default bookmarkModel;
