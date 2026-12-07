import { Request, Response, NextFunction } from 'express';
import { BookingService, BookingRequester } from '../services/booking.service';

function getRequester(req: Request): BookingRequester {
  return {
    userId: req.user!.userId,
    role: req.user!.role,
    companyId: req.user!.companyId ?? null,
  };
}

export class BookingController {
  static async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const { companyId, employeeId, customerId, status, dateFrom, dateTo, page, limit } = req.query;
      const result = await BookingService.list(
        {
          companyId: companyId as string | undefined,
          employeeId: employeeId as string | undefined,
          customerId: customerId as string | undefined,
          status: status as any,
          dateFrom: dateFrom as string | undefined,
          dateTo: dateTo as string | undefined,
          page: page ? parseInt(page as string) : undefined,
          limit: limit ? parseInt(limit as string) : undefined,
        },
        getRequester(req),
      );
      res.json({ status: 'success', data: result });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const booking = await BookingService.getById(req.params.id, getRequester(req));
      res.json({ status: 'success', data: { booking } });
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const booking = await BookingService.create(
        {
          customerId: req.body.customerId,
          employeeId: req.body.employeeId,
          serviceId: req.body.serviceId,
          companyId: req.body.companyId,
          date: req.body.date,
          startTime: req.body.startTime,
          notes: req.body.notes,
          couponCode: req.body.couponCode,
        },
        getRequester(req),
      );
      res.status(201).json({ status: 'success', data: { booking } });
    } catch (error) {
      next(error);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const booking = await BookingService.updateStatus(req.params.id, req.body.status, getRequester(req));
      res.json({ status: 'success', data: { booking } });
    } catch (error) {
      next(error);
    }
  }

  static async reschedule(req: Request, res: Response, next: NextFunction) {
    try {
      const booking = await BookingService.reschedule(req.params.id, getRequester(req), req.body);
      res.json({ status: 'success', data: { booking } });
    } catch (error) {
      next(error);
    }
  }

  static async delete(req: Request, res: Response, next: NextFunction) {
    try {
      await BookingService.delete(req.params.id, getRequester(req));
      res.json({ status: 'success', message: 'Booking removed' });
    } catch (error) {
      next(error);
    }
  }
}
