import { Router } from 'express';
import { WebsiteController } from '../controllers/website.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { checkRole } from '../middlewares/rbac.middleware';

const router = Router();

// Public: get full website for customer portal
router.get('/full/:companyId', WebsiteController.getFullWebsite);

// Protected: builder API (company admins and super admins only)
const builderAuth = [authMiddleware, checkRole(['COMPANY_ADMIN', 'SUPER_ADMIN'])];

router.get('/', ...builderAuth, WebsiteController.getSections);
router.get('/theme', ...builderAuth, WebsiteController.getTheme);
router.get('/:id', ...builderAuth, WebsiteController.getSection);
router.post('/', ...builderAuth, WebsiteController.createSection);
router.patch('/reorder', ...builderAuth, WebsiteController.reorderSections);
router.patch('/theme', ...builderAuth, WebsiteController.updateTheme);
router.patch('/:id', ...builderAuth, WebsiteController.updateSection);
router.delete('/:id', ...builderAuth, WebsiteController.deleteSection);

export default router;
