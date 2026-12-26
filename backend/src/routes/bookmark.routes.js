import { Router } from 'express';
import bookmarkController from '../controllers/bookmark.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// Require authentication for all bookmark routes
router.use(requireAuth);

router.get('/', bookmarkController.list);
router.post('/', bookmarkController.create);
router.delete('/:id', bookmarkController.remove);

export default router;
