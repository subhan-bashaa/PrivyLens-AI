import supportTicketModel from '../models/supportTicket.model.js';
import userModel from '../models/user.model.js';

const ALLOWED_CATEGORIES = [
  'General',
  'Policy Parsing',
  'Monitoring & Alerts',
  'Chrome Extension',
  'Feature Request',
  'Account & Security',
];

const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

export const supportController = {
  // GET /api/support/tickets
  async list(req, res, next) {
    try {
      const tickets = await supportTicketModel.findByUserId(req.user.id);
      return res.status(200).json({
        success: true,
        data: {
          tickets,
          count: tickets.length,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // POST /api/support/tickets
  async create(req, res, next) {
    try {
      const { subject, description, category, priority } = req.body || {};
      const userId = req.user.id;

      if (!subject || typeof subject !== 'string' || subject.trim().length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Subject must be at least 3 characters long.',
          error: 'VALIDATION_ERROR',
        });
      }

      if (!description || typeof description !== 'string' || description.trim().length < 10) {
        return res.status(400).json({
          success: false,
          message: 'Description must be at least 10 characters long.',
          error: 'VALIDATION_ERROR',
        });
      }

      const safeCategory = ALLOWED_CATEGORIES.includes(category) ? category : 'General';
      const safePriority = ALLOWED_PRIORITIES.includes(priority) ? priority : 'Medium';

      const user = await userModel.findById(userId);
      const ticket = await supportTicketModel.create({
        userId,
        userName: user?.name || req.user.name || 'Authenticated User',
        userEmail: user?.email || req.user.email || '',
        subject: subject.trim().slice(0, 255),
        description: description.trim(),
        category: safeCategory,
        priority: safePriority,
      });

      return res.status(201).json({
        success: true,
        message: 'Support ticket submitted successfully.',
        data: { ticket },
      });
    } catch (error) {
      next(error);
    }
  },
};

export default supportController;
