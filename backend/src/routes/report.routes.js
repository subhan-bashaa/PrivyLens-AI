import { Router } from 'express';
import reportController from '../controllers/report.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

// Require authentication for all report routes
router.use(requireAuth);

router.post('/:policyId', reportController.generate);
router.get('/', reportController.list);
router.get('/:id', reportController.getById);
router.delete('/:id', reportController.delete);

export default router;
