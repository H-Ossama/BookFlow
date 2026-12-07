import { BookingService, BookingRequester } from '../../src/services/booking.service';
import { BookingRepository } from '../../src/repositories/booking.repository';
import { EmployeeRepository } from '../../src/repositories/employee.repository';
import { prisma } from '../../src/config/database';
import { ForbiddenError } from '../../src/utils/errors';

jest.mock('../../src/repositories/booking.repository', () => ({
  BookingRepository: {
    findAll: jest.fn(),
    findById: jest.fn(),
    findOverlapping: jest.fn(),
    create: jest.fn(),
    updateStatus: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('../../src/repositories/employee.repository', () => ({
  EmployeeRepository: {
    findById: jest.fn(),
  },
}));

jest.mock('../../src/config/database', () => ({
  prisma: {
    service: { findUnique: jest.fn() },
    workingHours: { findFirst: jest.fn() },
    vacationDay: { findFirst: jest.fn() },
    holiday: { findFirst: jest.fn() },
    coupon: { findFirst: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}));

jest.mock('../../src/services/notification.service', () => ({
  NotificationTypes: {
    BOOKING_CREATED: 'BOOKING_CREATED',
    BOOKING_CONFIRMED: 'BOOKING_CONFIRMED',
    BOOKING_CANCELLED: 'BOOKING_CANCELLED',
    BOOKING_REJECTED: 'BOOKING_REJECTED',
    EMPLOYEE_BOOKING: 'EMPLOYEE_BOOKING',
  },
  NotificationService: {
    createNotification: jest.fn().mockResolvedValue(undefined),
    notifyCompanyAdmins: jest.fn().mockResolvedValue(undefined),
    notifyCompanyStaffWithPermission: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/services/email.service', () => ({
  EmailService: {
    sendBookingCreated: jest.fn().mockResolvedValue(undefined),
    sendBookingConfirmed: jest.fn().mockResolvedValue(undefined),
    sendBookingCancelled: jest.fn().mockResolvedValue(undefined),
  },
}));

const gymManager: BookingRequester = {
  userId: 'gym-manager',
  role: 'COMPANY_ADMIN',
  companyId: 'gym-company',
};

const salonBooking = {
  id: 'salon-booking',
  customerId: 'salon-customer',
  employeeId: 'salon-employee',
  serviceId: 'salon-service',
  companyId: 'salon-company',
  status: 'PENDING',
};

describe('BookingService tenant isolation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('list', () => {
    it('scopes a company manager to their own company regardless of query companyId', async () => {
      (BookingRepository.findAll as jest.Mock).mockResolvedValue({
        bookings: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });

      await BookingService.list({ companyId: 'salon-company' }, gymManager);

      expect(BookingRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ companyId: 'gym-company' }),
        1,
        20,
      );
    });

    it('allows SUPER_ADMIN to cross tenants via query companyId', async () => {
      (BookingRepository.findAll as jest.Mock).mockResolvedValue({
        bookings: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });

      await BookingService.list(
        { companyId: 'salon-company' },
        { userId: 'super', role: 'SUPER_ADMIN', companyId: null },
      );

      expect(BookingRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ companyId: 'salon-company' }),
        1,
        20,
      );
    });

    it('restricts customers to their own bookings', async () => {
      (BookingRepository.findAll as jest.Mock).mockResolvedValue({
        bookings: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });

      await BookingService.list(
        { companyId: 'salon-company', customerId: 'someone-else' },
        { userId: 'customer-a', role: 'CUSTOMER', companyId: null },
      );

      expect(BookingRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ customerId: 'customer-a' }),
        1,
        20,
      );
    });
  });

  describe('getById', () => {
    it('prevents a gym manager from reading a salon booking', async () => {
      (BookingRepository.findById as jest.Mock).mockResolvedValue(salonBooking);

      await expect(BookingService.getById('salon-booking', gymManager)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    it('allows a manager to read a booking from their own company', async () => {
      (BookingRepository.findById as jest.Mock).mockResolvedValue({
        ...salonBooking,
        companyId: 'gym-company',
      });

      await expect(BookingService.getById('salon-booking', gymManager)).resolves.toBeDefined();
    });
  });

  describe('updateStatus', () => {
    it('prevents a gym manager from updating a salon booking', async () => {
      (BookingRepository.findById as jest.Mock).mockResolvedValue(salonBooking);

      await expect(
        BookingService.updateStatus('salon-booking', 'CONFIRMED', gymManager),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(BookingRepository.updateStatus).not.toHaveBeenCalled();
    });
  });

  describe('reschedule', () => {
    it('prevents a gym manager from rescheduling a salon booking', async () => {
      (BookingRepository.findById as jest.Mock).mockResolvedValue(salonBooking);

      await expect(
        BookingService.reschedule('salon-booking', gymManager, {
          date: '2026-01-05',
          startTime: '10:00',
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(BookingRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('prevents a gym manager from deleting a salon booking', async () => {
      (BookingRepository.findById as jest.Mock).mockResolvedValue(salonBooking);

      await expect(
        BookingService.delete('salon-booking', gymManager),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(BookingRepository.delete).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('forces a customer booking to be created as the requesting customer', async () => {
      (prisma.service.findUnique as jest.Mock).mockResolvedValue({
        id: 'salon-service',
        companyId: 'salon-company',
        name: 'Haircut',
        duration: 60,
        price: 50,
        isActive: true,
      });
      (EmployeeRepository.findById as jest.Mock).mockResolvedValue({
        id: 'salon-employee',
        companyId: 'salon-company',
        userId: 'employee-user',
        isActive: true,
        user: { firstName: 'Emma', lastName: 'Stylist' },
      });
      (prisma.workingHours.findFirst as jest.Mock).mockResolvedValue({
        startTime: '09:00',
        endTime: '17:00',
      });
      (prisma.vacationDay.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.holiday.findFirst as jest.Mock).mockResolvedValue(null);
      (BookingRepository.findOverlapping as jest.Mock).mockResolvedValue([]);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'customer-a',
        firstName: 'Alice',
        lastName: 'Customer',
        email: 'alice@test.com',
      });
      (BookingRepository.create as jest.Mock).mockResolvedValue({
        id: 'new-booking',
        company: { name: 'Luxe Salon' },
      });

      await BookingService.create(
        {
          customerId: 'customer-b',
          employeeId: 'salon-employee',
          serviceId: 'salon-service',
          companyId: 'salon-company',
          date: '2026-01-05',
          startTime: '10:00',
        },
        { userId: 'customer-a', role: 'CUSTOMER', companyId: null },
      );

      expect(BookingRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ customerId: 'customer-a', companyId: 'salon-company' }),
      );
    });
  });
});
