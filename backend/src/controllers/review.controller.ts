import { Request, Response, NextFunction } from 'express';
import { ReviewService } from '../services/review.service';
import { resolveTenantCompanyId } from '../utils/tenant';

export class ReviewController {
  static async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const companyId = resolveTenantCompanyId(req);
      if (!companyId) return res.status(400).json({ status: 'error', message: 'companyId is required' });
      const data = await ReviewService.list(companyId);
      res.json({ status: 'success', data });
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const review = await ReviewService.create(req.user!.userId, req.body);
      res.status(201).json({ status: 'success', data: { review } });
    } catch (error) {
      next(error);
    }
  }
}
