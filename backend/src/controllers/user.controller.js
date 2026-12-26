import pool from '../config/db.js';
import profileModel from '../models/profile.model.js';
import userModel from '../models/user.model.js';

export const userController = {
  // GET /api/users/profile
  async getProfile(req, res, next) {
    try {
      const user = await userModel.findById(req.user.id);
      return res.status(200).json({
        success: true,
        data: {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role || 'general',
            deviceType: user.device_type || 'personal',
            privacyPreference: user.privacy_preference || {},
            createdAt: user.created_at,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // PUT /api/users/profile
  async updateProfile(req, res, next) {
    try {
      const { name, role, deviceType, privacyPreference } = req.body;
      const userId = req.user.id;

      if (name && typeof name === 'string' && name.trim().length > 0) {
        await userModel.updateName(userId, name.trim());
      }

      const existingUser = await userModel.findById(userId);
      const mergedPreference = {
        ...(existingUser?.privacy_preference || {}),
        ...(privacyPreference || {}),
      };

      const updatedProfile = await profileModel.upsert(userId, {
        role: role || existingUser?.role || req.user.role || 'general',
        deviceType: deviceType || existingUser?.device_type || req.user.device_type || 'personal',
        privacyPreference: mergedPreference,
      });

      const updatedUser = await userModel.findById(userId);

      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully.',
        data: {
          user: {
            id: updatedUser.id,
            name: updatedUser.name,
            email: updatedUser.email,
            role: updatedProfile.role,
            deviceType: updatedProfile.device_type,
            privacyPreference: updatedProfile.privacy_preference,
            updatedAt: updatedProfile.updated_at,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // GET /api/users/settings
  async getSettings(req, res, next) {
    try {
      const { rows } = await pool.query(
        'SELECT email_notifications, monitoring_notifications, theme, updated_at FROM user_settings WHERE user_id = $1;',
        [req.user.id]
      );

      const settings = rows[0] || {
        email_notifications: true,
        monitoring_notifications: true,
        theme: 'dark',
      };

      return res.status(200).json({
        success: true,
        data: { settings },
      });
    } catch (error) {
      next(error);
    }
  },

  // PUT /api/users/settings
  async updateSettings(req, res, next) {
    try {
      const { emailNotifications, monitoringNotifications, theme } = req.body;
      const userId = req.user.id;

      const { rows } = await pool.query(
        `INSERT INTO user_settings (user_id, email_notifications, monitoring_notifications, theme)
         VALUES ($1, COALESCE($2, true), COALESCE($3, true), COALESCE($4, 'dark'))
         ON CONFLICT (user_id) DO UPDATE
         SET email_notifications = COALESCE($2, user_settings.email_notifications),
             monitoring_notifications = COALESCE($3, user_settings.monitoring_notifications),
             theme = COALESCE($4, user_settings.theme),
             updated_at = CURRENT_TIMESTAMP
         RETURNING email_notifications, monitoring_notifications, theme, updated_at;`,
        [userId, emailNotifications, monitoringNotifications, theme]
      );

      return res.status(200).json({
        success: true,
        message: 'Settings updated successfully.',
        data: { settings: rows[0] },
      });
    } catch (error) {
      next(error);
    }
  },

  // GET /api/users/stats
  async getStats(req, res, next) {
    try {
      const userId = req.user.id;

      const [policiesCount, monitoringCount, alertsCount, avgScoreRes] = await Promise.all([
        pool.query('SELECT COUNT(*) FROM policies WHERE user_id = $1;', [userId]),
        pool.query('SELECT COUNT(*) FROM monitoring m JOIN policies p ON m.policy_id = p.id WHERE p.user_id = $1 AND m.enabled = true;', [userId]),
        pool.query('SELECT COUNT(*) FROM alerts WHERE user_id = $1 AND is_read = false;', [userId]),
        pool.query(
          `SELECT COALESCE(ROUND(AVG(pa.overall_score)::numeric, 1), 0.0) as avg_score
           FROM policies p
           JOIN policy_versions pv ON p.current_version_id = pv.id
           JOIN policy_analysis pa ON pa.policy_version_id = pv.id
           WHERE p.user_id = $1;`,
          [userId]
        ),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          stats: {
            totalPolicies: parseInt(policiesCount.rows[0].count, 10),
            monitoredPolicies: parseInt(monitoringCount.rows[0].count, 10),
            unreadAlerts: parseInt(alertsCount.rows[0].count, 10),
            averageScore: parseFloat(avgScoreRes.rows[0].avg_score) || 0.0,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // GET /api/users/export
  async exportData(req, res, next) {
    try {
      const userId = req.user.id;
      const [user, settingsRes, policiesRes, alertsRes, reportsRes] = await Promise.all([
        userModel.findById(userId),
        pool.query('SELECT email_notifications, monitoring_notifications, theme, updated_at FROM user_settings WHERE user_id = $1;', [userId]),
        pool.query(
          `SELECT p.id, p.title, p.policy_url, p.monitoring_enabled, p.created_at, p.updated_at,
                  pv.version_number, pa.overall_score, pa.risk_level
           FROM policies p
           LEFT JOIN policy_versions pv ON p.current_version_id = pv.id
           LEFT JOIN policy_analysis pa ON pa.policy_version_id = pv.id
           WHERE p.user_id = $1
           ORDER BY p.updated_at DESC;`,
          [userId]
        ),
        pool.query('SELECT id, policy_id, type, title, is_read, is_resolved, created_at FROM alerts WHERE user_id = $1 ORDER BY created_at DESC;', [userId]),
        pool.query('SELECT id, policy_id, report_url, created_at FROM reports WHERE user_id = $1 ORDER BY created_at DESC;', [userId]),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          archive: {
            exportedAt: new Date().toISOString(),
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
              privacyPreference: user.privacy_preference || {},
            },
            settings: settingsRes.rows[0] || {},
            policies: policiesRes.rows,
            alerts: alertsRes.rows,
            reports: reportsRes.rows,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // DELETE /api/users/account
  async deleteAccount(req, res, next) {
    try {
      const userId = req.user.id;
      const { confirmText } = req.body || {};
      if (confirmText !== 'DELETE') {
        return res.status(400).json({
          success: false,
          message: 'Please type DELETE to confirm permanent account deletion.',
          error: 'CONFIRMATION_REQUIRED',
        });
      }

      const { rows } = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id, email;', [userId]);
      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'User account not found.',
          error: 'USER_NOT_FOUND',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Account and all associated data permanently deleted.',
      });
    } catch (error) {
      next(error);
    }
  },
};

export default userController;
