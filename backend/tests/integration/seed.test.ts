import { main, prisma } from '../../prisma/seed';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('seed data identifiers', () => {
  beforeAll(async () => {
    await main();
  }, 60000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('generates UUID ids for seeded services', async () => {
    const services = await prisma.service.findMany({ take: 20 });
    expect(services.length).toBeGreaterThan(0);
    expect(services.every((service) => UUID.test(service.id))).toBe(true);
  });

  it('generates UUID ids for seeded bookings', async () => {
    const bookings = await prisma.booking.findMany({ take: 20 });
    expect(bookings.length).toBeGreaterThan(0);
    expect(bookings.every((booking) => UUID.test(booking.id))).toBe(true);
  });
});
