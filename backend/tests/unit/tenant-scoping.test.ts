import { EmployeeController } from '../../src/controllers/employee.controller';
import { ServiceController } from '../../src/controllers/service.controller';
import { AnalyticsController } from '../../src/controllers/analytics.controller';
import { CouponController } from '../../src/controllers/coupon.controller';
import { ReportController } from '../../src/controllers/report.controller';
import { EmployeeService } from '../../src/services/employee.service';
import { ServiceService } from '../../src/services/service.service';
import { AnalyticsService } from '../../src/services/analytics.service';
import { CouponService } from '../../src/services/coupon.service';
import { ReportService } from '../../src/services/report.service';

jest.mock('../../src/services/employee.service', () => ({
  EmployeeService: {
    create: jest.fn().mockResolvedValue({}),
    list: jest.fn().mockResolvedValue([]),
    getById: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue(undefined),
    getWorkingHours: jest.fn().mockResolvedValue([]),
    setWorkingHours: jest.fn().mockResolvedValue(undefined),
    addVacationDay: jest.fn().mockResolvedValue({}),
    removeVacationDay: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock('../../src/services/service.service', () => ({
  ServiceService: {
    update: jest.fn().mockResolvedValue({}),
    create: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue(undefined),
    list: jest.fn().mockResolvedValue({}),
    getById: jest.fn().mockResolvedValue({}),
  },
}));
jest.mock('../../src/services/analytics.service', () => ({
  AnalyticsService: { getDashboard: jest.fn().mockResolvedValue({}) },
}));
jest.mock('../../src/services/coupon.service', () => ({
  CouponService: {
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
  },
}));
jest.mock('../../src/services/report.service', () => ({
  ReportService: {
    getBookingsCSV: jest.fn().mockResolvedValue(''),
  },
}));

function mockRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.send = jest.fn().mockReturnValue(res);
  res.setHeader = jest.fn().mockReturnValue(res);
  return res;
}

const companyAdmin = {
  userId: 'admin-a',
  role: 'COMPANY_ADMIN' as const,
  companyId: 'company-a',
};

const superAdmin = {
  userId: 'super',
  role: 'SUPER_ADMIN' as const,
  companyId: null,
};

describe('tenant scoping from JWT', () => {
  beforeEach(() => jest.clearAllMocks());

  it('ignores a spoofed body companyId when creating an employee', async () => {
    const req: any = {
      user: companyAdmin,
      params: {},
      query: {},
      body: { companyId: 'company-b', email: 'e@test.com', firstName: 'A', lastName: 'B' },
    };

    await EmployeeController.create(req, mockRes(), jest.fn());

    expect(EmployeeService.create).toHaveBeenCalledWith(
      'company-a',
      'COMPANY_ADMIN',
      expect.objectContaining({ email: 'e@test.com' }),
    );
  });

  it('ignores a spoofed body companyId when updating a service', async () => {
    const req: any = {
      user: companyAdmin,
      params: { id: 'service-b' },
      query: {},
      body: { companyId: 'company-b', price: 1 },
    };

    await ServiceController.update(req, mockRes(), jest.fn());

    expect(ServiceService.update).toHaveBeenCalledWith(
      'service-b',
      'company-a',
      'admin-a',
      'COMPANY_ADMIN',
      expect.objectContaining({ price: 1 }),
    );
  });

  it('ignores a spoofed query companyId when reading analytics', async () => {
    const req: any = {
      user: companyAdmin,
      params: {},
      query: { companyId: 'company-b' },
      body: {},
    };

    await AnalyticsController.getDashboard(req, mockRes(), jest.fn());

    expect(AnalyticsService.getDashboard).toHaveBeenCalledWith(
      'company-a',
      undefined,
      undefined,
    );
  });

  it('ignores a spoofed query companyId when listing coupons', async () => {
    const req: any = {
      user: companyAdmin,
      params: {},
      query: { companyId: 'company-b' },
      body: {},
    };

    await CouponController.getAll(req, mockRes(), jest.fn());

    expect(CouponService.list).toHaveBeenCalledWith('company-a');
  });

  it('ignores a spoofed query companyId when exporting reports', async () => {
    const req: any = {
      user: companyAdmin,
      params: {},
      query: { companyId: 'company-b', dateFrom: '2026-01-01', dateTo: '2026-01-31' },
      body: {},
    };

    await ReportController.bookingsCSV(req, mockRes(), jest.fn());

    expect(ReportService.getBookingsCSV).toHaveBeenCalledWith(
      'company-a',
      '2026-01-01',
      '2026-01-31',
    );
  });

  it('lets SUPER_ADMIN select another tenant explicitly', async () => {
    const req: any = {
      user: superAdmin,
      params: {},
      query: { companyId: 'company-b' },
      body: {},
    };

    await AnalyticsController.getDashboard(req, mockRes(), jest.fn());

    expect(AnalyticsService.getDashboard).toHaveBeenCalledWith(
      'company-b',
      undefined,
      undefined,
    );
  });

  it('does not let a customer spoof a tenant via query', async () => {
    const req: any = {
      user: { userId: 'customer-a', role: 'CUSTOMER', companyId: null },
      params: {},
      query: { companyId: 'company-b' },
      body: {},
    };
    const next = jest.fn();

    await AnalyticsController.getDashboard(req, mockRes(), next);

    expect(AnalyticsService.getDashboard).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
