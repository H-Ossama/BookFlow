import { Request, Response, NextFunction } from 'express';
import { AnalyticsService } from '../services/analytics.service';
import { resolveTenantCompanyId } from '../utils/tenant';

export class AnalyticsController {
  static async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const companyId = resolveTenantCompanyId(req);
      if (!companyId) return res.status(400).json({ status: 'error', message: 'companyId is required' });
      const { dateFrom, dateTo } = req.query;
      const data = await AnalyticsService.getDashboard(companyId, dateFrom as string | undefined, dateTo as string | undefined);
      res.json({ status: 'success', data });
    } catch (error) {
      next(error);
    }
  }
}
