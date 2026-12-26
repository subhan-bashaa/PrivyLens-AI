import { Router } from 'express';
import supportController from '../controllers/support.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// Require authentication for all support routes
router.use(requireAuth);

router.get('/tickets', supportController.list);
router.post('/tickets', supportController.create);

export default router;
