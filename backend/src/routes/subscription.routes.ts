import { Router } from 'express';
import { SubscriptionController } from '../controllers/subscription.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { checkRole } from '../middlewares/rbac.middleware';

const router = Router();

router.get('/plans', SubscriptionController.getPlans);
router.get('/current', authMiddleware, SubscriptionController.getCurrent);
router.patch('/change', authMiddleware, checkRole(['COMPANY_ADMIN', 'SUPER_ADMIN']), SubscriptionController.changePlan);

export default router;
