import bookmarkModel from '../models/bookmark.model.js';
import policyModel from '../models/policy.model.js';

export const bookmarkController = {
  // GET /api/bookmarks
  async list(req, res, next) {
    try {
      const bookmarks = await bookmarkModel.findByUserId(req.user.id);
      return res.status(200).json({
        success: true,
        data: {
          bookmarks,
          count: bookmarks.length,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // POST /api/bookmarks
  async create(req, res, next) {
    try {
      const { policyId, title, url } = req.body;
      const userId = req.user.id;

      if (!policyId) {
        return res.status(400).json({
          success: false,
          message: 'policyId is required to bookmark a policy.',
          error: 'VALIDATION_ERROR',
        });
      }

      const policy = await policyModel.findById(policyId);
      if (!policy || (policy.user_id && policy.user_id !== userId)) {
        return res.status(404).json({
          success: false,
          message: 'Policy not found or unauthorized.',
          error: 'POLICY_NOT_FOUND',
        });
      }

      const existing = await bookmarkModel.findByUserAndPolicy(userId, policyId);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'This policy is already bookmarked.',
          error: 'DUPLICATE_BOOKMARK',
        });
      }

      const bookmark = await bookmarkModel.create({
        userId,
        policyId,
        title: (title || policy.title || 'Audited Privacy Policy').slice(0, 255),
        url: url || policy.policy_url || policy.website_url || '#',
      });

      return res.status(201).json({
        success: true,
        message: 'Policy bookmarked successfully.',
        data: { bookmark },
      });
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'This policy is already bookmarked.',
          error: 'DUPLICATE_BOOKMARK',
        });
      }
      next(error);
    }
  },

  // DELETE /api/bookmarks/:id
  async remove(req, res, next) {
    try {
      const deleted = await bookmarkModel.delete(req.params.id, req.user.id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'Bookmark not found or unauthorized.',
          error: 'BOOKMARK_NOT_FOUND',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Bookmark removed successfully.',
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  },
};

export default bookmarkController;
