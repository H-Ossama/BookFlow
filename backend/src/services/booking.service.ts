import { BookingRepository } from '../repositories/booking.repository';
import { EmployeeRepository } from '../repositories/employee.repository';
import { NotificationService, NotificationTypes } from './notification.service';
import { EmailService } from './email.service';
import { prisma } from '../config/database';
import { NotFoundError, ConflictError, BadRequestError, ForbiddenError } from '../utils/errors';
import type { BookingStatus, Role } from '@prisma/client';

export interface BookingRequester {
  userId: string;
  role: Role;
  companyId: string | null;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export class BookingService {
  private static assertCanAccess(
    booking: { customerId: string; companyId: string },
    requester: BookingRequester,
  ) {
    if (requester.role === 'SUPER_ADMIN') return;
    if (requester.role === 'CUSTOMER') {
      if (booking.customerId !== requester.userId) {
        throw new ForbiddenError('You can only access your own bookings');
      }
      return;
    }
    if (!requester.companyId || booking.companyId !== requester.companyId) {
      throw new ForbiddenError('You can only access bookings from your company');
    }
  }

  static async list(
    filters: {
      companyId?: string;
      employeeId?: string;
      customerId?: string;
      status?: BookingStatus;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      limit?: number;
    },
    requester: BookingRequester,
  ) {
    let companyId = filters.companyId;
    let customerId = filters.customerId;

    if (requester.role === 'SUPER_ADMIN') {
      // Super Admin is the only cross-tenant actor; honor explicit filters.
    } else if (requester.role === 'CUSTOMER') {
      // Customers are always restricted to their own bookings.
      customerId = requester.userId;
    } else {
      // Company users are scoped to their own tenant, regardless of query params.
      if (!requester.companyId) {
        throw new ForbiddenError('User is not associated with any company');
      }
      companyId = requester.companyId;
    }

    return BookingRepository.findAll(
      {
        companyId,
        employeeId: filters.employeeId,
        customerId,
        status: filters.status,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
      },
      filters.page || 1,
      filters.limit || 20,
    );
  }

  static async getById(bookingId: string, requester: BookingRequester) {
    const booking = await BookingRepository.findById(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    this.assertCanAccess(booking, requester);
    return booking;
  }

  static async create(
    data: {
      customerId?: string;
      employeeId: string;
      serviceId: string;
      companyId: string;
      date: string;
      startTime: string;
      notes?: string;
      couponCode?: string;
    },
    requester: BookingRequester,
  ) {
    let customerId: string;
    let companyId: string;

    if (requester.role === 'CUSTOMER') {
      // Customers may only book as themselves; ignore any customerId in the body.
      customerId = requester.userId;
      companyId = data.companyId;
    } else if (requester.role === 'SUPER_ADMIN') {
      customerId = data.customerId || requester.userId;
      companyId = data.companyId;
    } else {
      // Company users can book on behalf of customers within their own tenant only.
      if (!requester.companyId) {
        throw new ForbiddenError('User is not associated with any company');
      }
      customerId = data.customerId || requester.userId;
      companyId = requester.companyId;
    }

    const service = await prisma.service.findUnique({ where: { id: data.serviceId } });
    if (!service || service.companyId !== companyId) throw new NotFoundError('Service not found');
    if (!service.isActive) throw new BadRequestError('Service is not available');

    const employee = await EmployeeRepository.findById(data.employeeId);
    if (!employee || employee.companyId !== companyId) throw new NotFoundError('Employee not found');
    if (!employee.isActive) throw new BadRequestError('Employee is not available');

    const startMinutes = timeToMinutes(data.startTime);
    const endMinutes = startMinutes + service.duration;
    const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;

    const bookingDate = new Date(data.date);
    const dayOfWeek = bookingDate.getDay();
    const workingHours = await prisma.workingHours.findFirst({
      where: { employeeId: data.employeeId, dayOfWeek, isActive: true },
    });
    if (!workingHours) throw new BadRequestError('Employee does not work on this day');
    if (timeToMinutes(data.startTime) < timeToMinutes(workingHours.startTime) || endMinutes > timeToMinutes(workingHours.endTime)) {
      throw new BadRequestError('Booking time is outside working hours');
    }

    const vacation = await prisma.vacationDay.findFirst({
      where: { employeeId: data.employeeId, date: bookingDate },
    });
    if (vacation) throw new BadRequestError('Employee is on vacation on this date');

    const holiday = await prisma.holiday.findFirst({
      where: { companyId: companyId, date: bookingDate },
    });
    if (holiday) throw new BadRequestError(`Company is closed on ${holiday.name}`);

    const overlapping = await BookingRepository.findOverlapping(data.employeeId, data.date, data.startTime, endTime);
    if (overlapping.length > 0) throw new ConflictError('This time slot is already booked');

    let discountAmount = 0;
    let couponId: string | undefined;
    if (data.couponCode) {
      const coupon = await prisma.coupon.findFirst({
        where: { code: data.couponCode, companyId: companyId, isActive: true },
      });
      if (!coupon) throw new NotFoundError('Invalid coupon code');
      if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) throw new BadRequestError('Coupon has expired');
      if (coupon.maxUses && coupon.currentUses >= coupon.maxUses) throw new BadRequestError('Coupon usage limit reached');
      discountAmount = service.price * (coupon.discountPercent / 100);
      couponId = coupon.id;
      await prisma.coupon.update({ where: { id: coupon.id }, data: { currentUses: { increment: 1 } } });
    }

    const totalPrice = service.price - discountAmount;

    const booking = await BookingRepository.create({
      customerId: customerId,
      employeeId: data.employeeId,
      serviceId: data.serviceId,
      companyId: companyId,
      date: bookingDate,
      startTime: data.startTime,
      endTime,
      notes: data.notes,
      totalPrice,
      discountAmount,
      couponId,
    });

    const employeeName = `${employee.user.firstName} ${employee.user.lastName}`;
    const customerUser = await prisma.user.findUnique({ where: { id: customerId } });
    const customerName = customerUser ? `${customerUser.firstName} ${customerUser.lastName}` : 'A customer';

    // Notify the customer
    NotificationService.createNotification(customerId, NotificationTypes.BOOKING_CREATED,
      'Booking Created', `Your ${service.name} booking on ${data.date} at ${data.startTime} with ${employeeName} is pending confirmation.`
    ).catch(() => {});

    // Notify the assigned employee specifically
    NotificationService.createNotification(employee.userId, NotificationTypes.BOOKING_CREATED,
      'New Booking Assigned', `${customerName} booked ${service.name} on ${data.date} at ${data.startTime}.`
    ).catch(() => {});

    // Notify company admins
    NotificationService.notifyCompanyAdmins(companyId, NotificationTypes.EMPLOYEE_BOOKING,
      'New Staff Booking', `${employeeName} received a new booking for ${service.name} from ${customerName} on ${data.date} at ${data.startTime}.`
    ).catch(() => {});

    // Notify staff with bookings permission (senior staff, managers)
    NotificationService.notifyCompanyStaffWithPermission(companyId, 'bookings', NotificationTypes.EMPLOYEE_BOOKING,
      'New Booking in Queue', `${customerName} booked ${service.name} with ${employeeName} on ${data.date} at ${data.startTime}.`
    ).catch(() => {});

    if (customerUser?.email) {
      EmailService.sendBookingCreated(customerUser.email, {
        customerName,
        serviceName: service.name,
        employeeName,
        date: data.date,
        time: data.startTime,
        price: totalPrice,
        companyName: booking.company.name,
      }).catch(() => {});
    }

    return booking;
  }

  static async updateStatus(bookingId: string, status: BookingStatus, requester: BookingRequester) {
    const booking = await BookingRepository.findById(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    this.assertCanAccess(booking, requester);

    if (requester.role === 'CUSTOMER' && status !== 'CANCELLED') {
      throw new ForbiddenError('Customers can only cancel bookings');
    }

    if (booking.status === 'COMPLETED' || booking.status === 'CANCELLED' || booking.status === 'REJECTED') {
      throw new BadRequestError(`Cannot change a ${booking.status.toLowerCase()} booking`);
    }

    if (status === 'CONFIRMED') {
      const overlapping = await BookingRepository.findOverlapping(
        booking.employeeId,
        booking.date.toISOString().split('T')[0],
        booking.startTime,
        booking.endTime,
        booking.id,
      );
      if (overlapping.length > 0) throw new ConflictError('Time slot is no longer available');
    }

    const updated = await BookingRepository.updateStatus(bookingId, status);

    if (status === 'CONFIRMED' || status === 'CANCELLED' || status === 'REJECTED') {
      const customerUser = await prisma.user.findUnique({ where: { id: booking.customerId } });
      const dateStr = booking.date.toISOString().split('T')[0];
      const employeeName = `${booking.employee.user.firstName} ${booking.employee.user.lastName}`;
      const serviceName = booking.service.name;

      if (status === 'CONFIRMED') {
        NotificationService.createNotification(booking.customerId, NotificationTypes.BOOKING_CONFIRMED,
          'Booking Confirmed', `Your ${serviceName} booking on ${dateStr} at ${booking.startTime} with ${employeeName} is confirmed.`
        ).catch(() => {});
        NotificationService.createNotification(booking.employee.userId, NotificationTypes.BOOKING_CONFIRMED,
          'Booking Confirmed', `Your ${serviceName} booking with customer on ${dateStr} at ${booking.startTime} has been confirmed.`
        ).catch(() => {});
        if (customerUser?.email) {
          EmailService.sendBookingConfirmed(customerUser.email, {
            customerName: `${customerUser.firstName} ${customerUser.lastName}`,
            serviceName,
            employeeName,
            date: dateStr,
            time: booking.startTime,
            price: booking.totalPrice,
            companyName: booking.company.name,
          }).catch(() => {});
        }
      } else if (status === 'CANCELLED') {
        NotificationService.createNotification(booking.customerId, NotificationTypes.BOOKING_CANCELLED,
          'Booking Cancelled', `Your ${serviceName} booking on ${dateStr} at ${booking.startTime} has been cancelled.`
        ).catch(() => {});
        NotificationService.createNotification(booking.employee.userId, NotificationTypes.BOOKING_CANCELLED,
          'Booking Cancelled', `The ${serviceName} booking on ${dateStr} at ${booking.startTime} has been cancelled.`
        ).catch(() => {});
        if (customerUser?.email) {
          EmailService.sendBookingCancelled(customerUser.email, {
            customerName: `${customerUser.firstName} ${customerUser.lastName}`,
            serviceName,
            employeeName,
            date: dateStr,
            time: booking.startTime,
            price: booking.totalPrice,
            companyName: booking.company.name,
          }).catch(() => {});
        }
      } else if (status === 'REJECTED') {
        NotificationService.createNotification(booking.customerId, NotificationTypes.BOOKING_REJECTED,
          'Booking Rejected', `Your ${serviceName} booking on ${dateStr} at ${booking.startTime} has been rejected.`
        ).catch(() => {});
        NotificationService.createNotification(booking.employee.userId, NotificationTypes.BOOKING_REJECTED,
          'Booking Rejected', `The ${serviceName} booking on ${dateStr} at ${booking.startTime} has been rejected.`
        ).catch(() => {});
      }
    }

    return updated;
  }

  static async reschedule(bookingId: string, requester: BookingRequester, data: { date: string; startTime: string }) {
    if (requester.role !== 'COMPANY_ADMIN' && requester.role !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Only admins can reschedule bookings');
    }
    const booking = await BookingRepository.findById(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    this.assertCanAccess(booking, requester);
    if (booking.status === 'COMPLETED' || booking.status === 'CANCELLED' || booking.status === 'REJECTED') {
      throw new BadRequestError('Cannot reschedule a completed or cancelled booking');
    }

    const startMinutes = timeToMinutes(data.startTime);
    const endMinutes = startMinutes + booking.service.duration;
    const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;

    const bookingDate = new Date(data.date);
    const dayOfWeek = bookingDate.getDay();
    const workingHours = await prisma.workingHours.findFirst({
      where: { employeeId: booking.employeeId, dayOfWeek, isActive: true },
    });
    if (!workingHours) throw new BadRequestError('Employee does not work on this day');
    if (timeToMinutes(data.startTime) < timeToMinutes(workingHours.startTime) || endMinutes > timeToMinutes(workingHours.endTime)) {
      throw new BadRequestError('New time is outside working hours');
    }

    const vacation = await prisma.vacationDay.findFirst({
      where: { employeeId: booking.employeeId, date: bookingDate },
    });
    if (vacation) throw new BadRequestError('Employee is on vacation on this date');

    const overlapping = await BookingRepository.findOverlapping(booking.employeeId, data.date, data.startTime, endTime, bookingId);
    if (overlapping.length > 0) throw new ConflictError('This time slot is no longer available');

    return BookingRepository.update(bookingId, {
      date: bookingDate,
      startTime: data.startTime,
      endTime,
    });
  }

  static async delete(bookingId: string, requester: BookingRequester) {
    if (requester.role !== 'COMPANY_ADMIN' && requester.role !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Only admins can delete bookings');
    }
    const booking = await BookingRepository.findById(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    this.assertCanAccess(booking, requester);
    return BookingRepository.delete(bookingId);
  }
}
