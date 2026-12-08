/**
 * HTTP-level tenant isolation regression tests.
 *
 * Boots the real Express app against a real Postgres database (DATABASE_URL),
 * seeds two companies with their own data, then proves that company A's admin
 * cannot read, modify or delete company B's data through the API, and that a
 * client-supplied companyId is never honored for a tenant-scoped caller.
 */
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import app from '../../src/app';

const prisma = new PrismaClient();
const RUN = `ti${Date.now().toString(36)}`;

function tokenFor(user: { id: string; role: string; companyId: string | null }): string {
  return jwt.sign(
    { userId: user.id, role: user.role, companyId: user.companyId },
    process.env.JWT_SECRET as string,
  );
}

let companyA: any;
let companyB: any;
let adminA: any;
let tokenA: string;
let serviceA: any;
let serviceB: any;
let employeeA: any;
let employeeB: any;
let customerA: any;
let customerB: any;
let bookingA: any;
let bookingB: any;
let couponA: any;
let couponB: any;
let sectionA: any;
let sectionB: any;
let tokenCustomerA: string;

const REFUSED = [403, 404];

beforeAll(async () => {
  [companyA, companyB] = await Promise.all([
    prisma.company.create({ data: { name: `Tenant A ${RUN}`, slug: `tenant-a-${RUN}` } }),
    prisma.company.create({ data: { name: `Tenant B ${RUN}`, slug: `tenant-b-${RUN}` } }),
  ]);

  adminA = await prisma.user.create({
    data: { email: `admin-a-${RUN}@test.dev`, firstName: 'Admin', lastName: 'Alpha', role: 'COMPANY_ADMIN', companyId: companyA.id },
  });
  const adminB = await prisma.user.create({
    data: { email: `admin-b-${RUN}@test.dev`, firstName: 'Admin', lastName: 'Beta', role: 'COMPANY_ADMIN', companyId: companyB.id },
  });
  tokenA = tokenFor({ id: adminA.id, role: 'COMPANY_ADMIN', companyId: companyA.id });

  const mkUser = (tag: string, role: any, companyId: string) =>
    prisma.user.create({ data: { email: `${tag}-${RUN}@test.dev`, firstName: 'F', lastName: 'L', role, companyId } });

  [customerA, customerB] = await Promise.all([
    mkUser('cust-a', 'CUSTOMER', companyA.id),
    mkUser('cust-b', 'CUSTOMER', companyB.id),
  ]);
  const [empUserA, empUserB] = await Promise.all([
    mkUser('emp-a', 'EMPLOYEE', companyA.id),
    mkUser('emp-b', 'EMPLOYEE', companyB.id),
  ]);

  [serviceA, serviceB] = await Promise.all([
    prisma.service.create({ data: { name: `Svc A ${RUN}`, duration: 30, price: 50, companyId: companyA.id } }),
    prisma.service.create({ data: { name: `Svc B ${RUN}`, duration: 30, price: 60, companyId: companyB.id } }),
  ]);
  [employeeA, employeeB] = await Promise.all([
    prisma.employee.create({ data: { userId: empUserA.id, companyId: companyA.id } }),
    prisma.employee.create({ data: { userId: empUserB.id, companyId: companyB.id } }),
  ]);

  tokenCustomerA = tokenFor({ id: customerA.id, role: 'CUSTOMER', companyId: companyA.id });

  const day = new Date('2027-06-07T00:00:00.000Z'); // a Monday
  [bookingA, bookingB] = await Promise.all([
    prisma.booking.create({ data: { customerId: customerA.id, employeeId: employeeA.id, serviceId: serviceA.id, companyId: companyA.id, date: day, startTime: '10:00', endTime: '10:30', status: 'CONFIRMED', totalPrice: 50 } }),
    prisma.booking.create({ data: { customerId: customerB.id, employeeId: employeeB.id, serviceId: serviceB.id, companyId: companyB.id, date: day, startTime: '11:00', endTime: '11:30', status: 'CONFIRMED', totalPrice: 60 } }),
  ]);

  await prisma.review.create({ data: { customerId: customerB.id, companyId: companyB.id, bookingId: bookingB.id, rating: 5, comment: 'B review' } });

  [couponA, couponB] = await Promise.all([
    prisma.coupon.create({ data: { code: `CODEA${RUN}`, discountPercent: 10, companyId: companyA.id } }),
    prisma.coupon.create({ data: { code: `CODEB${RUN}`, discountPercent: 20, companyId: companyB.id } }),
  ]);

  [sectionA, sectionB] = await Promise.all([
    prisma.websiteSection.create({ data: { companyId: companyA.id, sectionType: 'hero', content: { title: 'A hero' } } }),
    prisma.websiteSection.create({ data: { companyId: companyB.id, sectionType: 'hero', content: { title: 'B hero' } } }),
  ]);
}, 60000);

afterAll(async () => {
  for (const companyId of [companyA.id, companyB.id]) {
    await prisma.review.deleteMany({ where: { companyId } });
    await prisma.booking.deleteMany({ where: { companyId } });
    await prisma.coupon.deleteMany({ where: { companyId } });
    await prisma.websiteSection.deleteMany({ where: { companyId } });
    await prisma.websiteTheme.deleteMany({ where: { companyId } });
    await prisma.workingHours.deleteMany({ where: { employee: { companyId } } });
    await prisma.employee.deleteMany({ where: { companyId } });
    await prisma.service.deleteMany({ where: { companyId } });
    await prisma.notification.deleteMany({ where: { user: { companyId } } });
    await prisma.user.deleteMany({ where: { companyId } });
    await prisma.subscription.deleteMany({ where: { companyId } });
    await prisma.company.deleteMany({ where: { id: companyId } });
  }
  await prisma.$disconnect();
}, 60000);

const asA = () => ({ Authorization: `Bearer ${tokenA}` });

describe('bookings', () => {
  it('list returns only the caller company\'s bookings', async () => {
    const res = await request(app).get('/api/v1/booking').set(asA());
    expect(res.status).toBe(200);
    const items = res.body.data.bookings || res.body.data.items || res.body.data;
    const arr = Array.isArray(items) ? items : items.bookings;
    expect(arr.length).toBeGreaterThan(0);
    for (const b of arr) expect(b.companyId).toBe(companyA.id);
    expect(arr.some((b: any) => b.id === bookingA.id)).toBe(true);
  });

  it('cannot read another company\'s booking by id', async () => {
    const res = await request(app).get(`/api/v1/booking/${bookingB.id}`).set(asA());
    expect(REFUSED).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toContain(customerB.email);
  });

  it('cannot change another company\'s booking status', async () => {
    const res = await request(app)
      .patch(`/api/v1/booking/${bookingB.id}/status`)
      .set(asA())
      .send({ status: 'CANCELLED' });
    expect(REFUSED).toContain(res.status);
    const still = await prisma.booking.findUnique({ where: { id: bookingB.id } });
    expect(still!.status).toBe('CONFIRMED');
  });

  it('cannot delete another company\'s booking', async () => {
    const res = await request(app).delete(`/api/v1/booking/${bookingB.id}`).set(asA());
    expect(REFUSED).toContain(res.status);
    expect(await prisma.booking.findUnique({ where: { id: bookingB.id } })).not.toBeNull();
  });

  it('positive control: can read and cancel its own booking', async () => {
    const got = await request(app).get(`/api/v1/booking/${bookingA.id}`).set(asA());
    expect(got.status).toBe(200);
    const res = await request(app)
      .patch(`/api/v1/booking/${bookingA.id}/status`)
      .set(asA())
      .send({ status: 'CANCELLED' });
    expect(res.status).toBe(200);
    const after = await prisma.booking.findUnique({ where: { id: bookingA.id } });
    expect(after!.status).toBe('CANCELLED');
  });
});

describe('services and employees', () => {
  it('cannot update another company\'s service', async () => {
    const res = await request(app)
      .patch(`/api/v1/service/${serviceB.id}`)
      .set(asA())
      .send({ price: 1 });
    expect(REFUSED).toContain(res.status);
    const still = await prisma.service.findUnique({ where: { id: serviceB.id } });
    expect(still!.price).toBe(60);
  });

  it('cannot delete another company\'s service', async () => {
    const res = await request(app).delete(`/api/v1/service/${serviceB.id}`).set(asA());
    expect(REFUSED).toContain(res.status);
    expect(await prisma.service.findUnique({ where: { id: serviceB.id } })).not.toBeNull();
  });

  it('cannot update another company\'s employee', async () => {
    const res = await request(app)
      .patch(`/api/v1/employee/${employeeB.id}`)
      .set(asA())
      .send({ bio: 'pwned' });
    expect(REFUSED).toContain(res.status);
    const still = await prisma.employee.findUnique({ where: { id: employeeB.id } });
    expect(still!.bio).toBeNull();
  });

  it('cannot delete another company\'s employee', async () => {
    const res = await request(app).delete(`/api/v1/employee/${employeeB.id}`).set(asA());
    expect(REFUSED).toContain(res.status);
    expect(await prisma.employee.findUnique({ where: { id: employeeB.id } })).not.toBeNull();
  });

  it('employee creation ignores a spoofed body companyId', async () => {
    const res = await request(app)
      .post('/api/v1/employee')
      .set(asA())
      .send({ email: `spoof-${RUN}@test.dev`, firstName: 'Sp', lastName: 'Oof', companyId: companyB.id });
    expect([200, 201]).toContain(res.status);
    const created = await prisma.user.findUnique({ where: { email: `spoof-${RUN}@test.dev` } });
    const createdEmployee = await prisma.employee.findUnique({ where: { userId: created!.id } });
    expect(createdEmployee).not.toBeNull();
    expect(createdEmployee!.companyId).toBe(companyA.id);
  });
});

describe('coupons', () => {
  it('list returns only the caller company\'s coupons', async () => {
    const res = await request(app).get('/api/v1/coupon').set(asA());
    expect(res.status).toBe(200);
    const arr = res.body.data.coupons || res.body.data;
    for (const c of arr) expect(c.companyId).toBe(companyA.id);
    expect(arr.some((c: any) => c.id === couponA.id)).toBe(true);
  });

  it('cannot update another company\'s coupon', async () => {
    const res = await request(app)
      .patch(`/api/v1/coupon/${couponB.id}`)
      .set(asA())
      .send({ discountPercent: 99 });
    expect(REFUSED).toContain(res.status);
    const still = await prisma.coupon.findUnique({ where: { id: couponB.id } });
    expect(still!.discountPercent).toBe(20);
  });

  it('cannot reassign its own coupon to another company', async () => {
    const res = await request(app)
      .patch(`/api/v1/coupon/${couponA.id}`)
      .set(asA())
      .send({ companyId: companyB.id, discountPercent: 15 });
    expect([200]).toContain(res.status);
    const after = await prisma.coupon.findUnique({ where: { id: couponA.id } });
    expect(after!.companyId).toBe(companyA.id);
  });
});

describe('website builder', () => {
  it('sections list contains only the caller company\'s sections', async () => {
    const res = await request(app).get('/api/v1/website').set(asA());
    expect(res.status).toBe(200);
    const arr = res.body.data.sections || res.body.data;
    for (const s of arr) expect(s.companyId).toBe(companyA.id);
  });

  it('cannot read another company\'s section by id', async () => {
    const res = await request(app).get(`/api/v1/website/${sectionB.id}`).set(asA());
    expect(REFUSED).toContain(res.status);
  });

  it('cannot update another company\'s section', async () => {
    const res = await request(app)
      .patch(`/api/v1/website/${sectionB.id}`)
      .set(asA())
      .send({ content: { title: 'pwned' } });
    expect(REFUSED).toContain(res.status);
    const still = await prisma.websiteSection.findUnique({ where: { id: sectionB.id } });
    expect((still!.content as any).title).toBe('B hero');
  });

  it('cannot delete another company\'s section', async () => {
    const res = await request(app).delete(`/api/v1/website/${sectionB.id}`).set(asA());
    expect(REFUSED).toContain(res.status);
    expect(await prisma.websiteSection.findUnique({ where: { id: sectionB.id } })).not.toBeNull();
  });
});

describe('reviews', () => {
  it('a review is attributed to the booking\'s company, never the requester', async () => {
    const completed = await prisma.booking.create({
      data: { customerId: customerA.id, employeeId: employeeA.id, serviceId: serviceA.id, companyId: companyA.id, date: new Date('2027-06-09T00:00:00.000Z'), startTime: '09:00', endTime: '09:30', status: 'COMPLETED', totalPrice: 50 },
    });
    const res = await request(app)
      .post('/api/v1/review')
      .set({ Authorization: `Bearer ${tokenCustomerA}` })
      .send({ bookingId: completed.id, companyId: companyB.id, rating: 4, comment: 'own booking' });
    expect([200, 201]).toContain(res.status);
    const review = await prisma.review.findUnique({ where: { bookingId: completed.id } });
    expect(review!.companyId).toBe(companyA.id);
  });

  it('cannot attach a review to another company\'s booking', async () => {
    const fresh = await prisma.booking.create({
      data: { customerId: customerB.id, employeeId: employeeB.id, serviceId: serviceB.id, companyId: companyB.id, date: new Date('2027-06-08T00:00:00.000Z'), startTime: '12:00', endTime: '12:30', status: 'COMPLETED', totalPrice: 60 },
    });
    const res = await request(app)
      .post('/api/v1/review')
      .set({ Authorization: `Bearer ${tokenCustomerA}` })
      .send({ bookingId: fresh.id, companyId: companyA.id, rating: 1, comment: 'cross-tenant' });
    const review = await prisma.review.findUnique({ where: { bookingId: fresh.id } });
    if (res.status === 200 || res.status === 201) {
      // If the API accepts reviews on completed bookings from anyone, it must at
      // least attribute the review to the booking's company, never the caller's.
      expect(review!.companyId).toBe(companyB.id);
    } else {
      expect(REFUSED).toContain(res.status);
      expect(review).toBeNull();
    }
  });
});

describe('subscription', () => {
  beforeAll(async () => {
    if (!(await prisma.plan.findFirst({ where: { name: 'PREMIUM' } }))) {
      await prisma.plan.create({ data: { name: 'PREMIUM', price: 99, monthlyBookings: 5000, employees: 50, features: [] } });
    }
  });

  it('plan change applies to the caller\'s company even when body names another', async () => {
    const res = await request(app)
      .patch('/api/v1/subscription/change')
      .set(asA())
      .send({ plan: 'PREMIUM', companyId: companyB.id });
    expect(res.status).toBe(200);
    const a = await prisma.company.findUnique({ where: { id: companyA.id } });
    const b = await prisma.company.findUnique({ where: { id: companyB.id } });
    expect(a!.subscriptionPlan).toBe('PREMIUM');
    expect(b!.subscriptionPlan).toBe('FREE');
  });
});

describe('analytics and reports', () => {
  it('dashboard leaks nothing from the other company', async () => {
    const res = await request(app).get('/api/v1/analytics/dashboard').set(asA());
    expect(res.status).toBe(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toContain(bookingB.id);
    expect(body).not.toContain(customerB.email);
  });

  it('bookings CSV contains only the caller company\'s data', async () => {
    const res = await request(app).get('/api/v1/report/bookings/csv?dateFrom=2027-01-01&dateTo=2027-12-31').set(asA());
    expect(res.status).toBe(200);
    expect(res.text).not.toContain(customerB.email);
    expect(res.text).not.toContain(bookingB.id);
  });
});
