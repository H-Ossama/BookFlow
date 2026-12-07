import { CouponService } from '../../src/services/coupon.service';
import { CouponRepository } from '../../src/repositories/coupon.repository';
import { NotFoundError } from '../../src/utils/errors';

jest.mock('../../src/repositories/coupon.repository', () => ({
  CouponRepository: {
    findByCompany: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
}));

const salonCoupon = {
  id: 'coupon-1',
  code: 'SAVE10',
  companyId: 'salon-company',
  discountPercent: 10,
  isActive: true,
};

describe('CouponService.update tenant integrity', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does not allow a coupon to be reassigned to another company via body companyId', async () => {
    (CouponRepository.findById as jest.Mock).mockResolvedValue(salonCoupon);
    (CouponRepository.update as jest.Mock).mockResolvedValue({});

    await CouponService.update(
      'coupon-1',
      'salon-company',
      'COMPANY_ADMIN',
      { discountPercent: 20, companyId: 'gym-company' },
    );

    expect(CouponRepository.update).toHaveBeenCalledWith('coupon-1', {
      discountPercent: 20,
    });
  });

  it('rejects updating a coupon owned by another company', async () => {
    (CouponRepository.findById as jest.Mock).mockResolvedValue(salonCoupon);

    await expect(
      CouponService.update('coupon-1', 'gym-company', 'COMPANY_ADMIN', { discountPercent: 20 }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(CouponRepository.update).not.toHaveBeenCalled();
  });
});
