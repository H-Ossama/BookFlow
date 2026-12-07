import { ReviewService } from '../../src/services/review.service';
import { ReviewRepository } from '../../src/repositories/review.repository';
import { BookingRepository } from '../../src/repositories/booking.repository';
import { ConflictError, NotFoundError } from '../../src/utils/errors';

jest.mock('../../src/repositories/review.repository', () => ({
  ReviewRepository: {
    findByCompany: jest.fn(),
    getAverageRating: jest.fn(),
    findByBooking: jest.fn(),
    create: jest.fn(),
  },
}));

jest.mock('../../src/repositories/booking.repository', () => ({
  BookingRepository: {
    findById: jest.fn(),
  },
}));

const completedBooking = {
  id: 'booking-1',
  customerId: 'customer-a',
  companyId: 'salon-company',
  status: 'COMPLETED',
};

describe('ReviewService.create tenant integrity', () => {
  beforeEach(() => jest.clearAllMocks());

  it('attributes the review to the booking company, not a body-supplied company', async () => {
    (BookingRepository.findById as jest.Mock).mockResolvedValue(completedBooking);
    (ReviewRepository.findByBooking as jest.Mock).mockResolvedValue(null);
    (ReviewRepository.create as jest.Mock).mockResolvedValue({});

    await ReviewService.create('customer-a', {
      bookingId: 'booking-1',
      companyId: 'gym-company',
      rating: 5,
      comment: 'Great',
    });

    expect(ReviewRepository.create).toHaveBeenCalledWith({
      customerId: 'customer-a',
      bookingId: 'booking-1',
      companyId: 'salon-company',
      rating: 5,
      comment: 'Great',
    });
  });

  it('rejects reviewing a booking that belongs to another customer', async () => {
    (BookingRepository.findById as jest.Mock).mockResolvedValue(completedBooking);

    await expect(
      ReviewService.create('customer-b', {
        bookingId: 'booking-1',
        companyId: 'salon-company',
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(ReviewRepository.create).not.toHaveBeenCalled();
  });

  it('rejects a second review for the same booking', async () => {
    (BookingRepository.findById as jest.Mock).mockResolvedValue(completedBooking);
    (ReviewRepository.findByBooking as jest.Mock).mockResolvedValue({ id: 'review-1' });

    await expect(
      ReviewService.create('customer-a', {
        bookingId: 'booking-1',
        companyId: 'salon-company',
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(ReviewRepository.create).not.toHaveBeenCalled();
  });
});
