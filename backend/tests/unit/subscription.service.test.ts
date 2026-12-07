import { SubscriptionService } from '../../src/services/subscription.service';
import { SubscriptionRepository } from '../../src/repositories/subscription.repository';
import { NotificationService } from '../../src/services/notification.service';
import { prisma } from '../../src/config/database';
import { ForbiddenError } from '../../src/utils/errors';

jest.mock('../../src/repositories/subscription.repository', () => ({
  SubscriptionRepository: {
    createOrUpdate: jest.fn().mockResolvedValue({}),
  },
}));

jest.mock('../../src/services/notification.service', () => ({
  NotificationTypes: { SUBSCRIPTION_CHANGED: 'subscription_changed' },
  NotificationService: {
    notifyCompanyAdmins: jest.fn().mockResolvedValue(undefined),
    notifySuperAdmins: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/config/database', () => ({
  prisma: {
    plan: { findFirst: jest.fn() },
    company: { findUnique: jest.fn(), update: jest.fn() },
  },
}));

describe('SubscriptionService.changePlan authorization', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects an EMPLOYEE trying to change the company plan', async () => {
    await expect(
      SubscriptionService.changePlan('company-a', 'PREMIUM', 'EMPLOYEE'),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(prisma.plan.findFirst).not.toHaveBeenCalled();
    expect(SubscriptionRepository.createOrUpdate).not.toHaveBeenCalled();
  });

  it('rejects a CUSTOMER trying to change a company plan', async () => {
    await expect(
      SubscriptionService.changePlan('company-a', 'PREMIUM', 'CUSTOMER'),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(SubscriptionRepository.createOrUpdate).not.toHaveBeenCalled();
  });

  it('allows a COMPANY_ADMIN to change their plan', async () => {
    (prisma.plan.findFirst as jest.Mock).mockResolvedValue({ name: 'PREMIUM', isActive: true });
    (prisma.company.findUnique as jest.Mock).mockResolvedValue({
      id: 'company-a',
      name: 'Luxe Salon',
      subscriptionPlan: 'FREE',
    });
    (prisma.company.update as jest.Mock).mockResolvedValue({});

    await expect(
      SubscriptionService.changePlan('company-a', 'PREMIUM', 'COMPANY_ADMIN'),
    ).resolves.toEqual({ plan: 'PREMIUM', message: 'Subscription changed to PREMIUM' });
    expect(SubscriptionRepository.createOrUpdate).toHaveBeenCalled();
  });
});
