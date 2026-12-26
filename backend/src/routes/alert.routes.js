import { Router } from 'express';
import alertController from '../controllers/alert.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// Protect all alert routes with JWT authentication
router.use(requireAuth);

router.get('/', alertController.list);
router.patch('/read-all', alertController.markAllRead);
router.delete('/resolved', alertController.clearResolved);
router.patch('/:id/read', alertController.markRead);
router.patch('/:id/resolve', alertController.markResolved);
router.delete('/:id', alertController.delete);

export default router;
