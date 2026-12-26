import pool from '../config/db.js';

export const supportTicketModel = {
  async create({ userId, userName, userEmail, subject, description, category = 'General', priority = 'Medium' }) {
    const query = `
      INSERT INTO support_tickets (user_id, user_name, user_email, subject, description, category, priority, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'Open')
      RETURNING id, user_id, user_name, user_email, subject, description, category, priority, status, created_at, updated_at;
    `;
    const { rows } = await pool.query(query, [
      userId,
      userName || null,
      userEmail || null,
      subject,
      description,
      category,
      priority,
    ]);
    return rows[0];
  },

  async findByUserId(userId) {
    const query = `
      SELECT id, user_id, user_name, user_email, subject, description, category, priority, status, created_at, updated_at
      FROM support_tickets
      WHERE user_id = $1
      ORDER BY created_at DESC;
    `;
    const { rows } = await pool.query(query, [userId]);
    return rows;
  },
};

export default supportTicketModel;
