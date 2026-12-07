import { WebsiteService } from '../../src/services/website.service';
import { WebsiteRepository } from '../../src/repositories/website.repository';
import { NotFoundError } from '../../src/utils/errors';

jest.mock('../../src/repositories/website.repository', () => ({
  WebsiteRepository: {
    getSections: jest.fn(),
    getSection: jest.fn(),
    createSection: jest.fn(),
    updateSection: jest.fn(),
    deleteSection: jest.fn(),
    reorderSections: jest.fn(),
    getTheme: jest.fn(),
    upsertTheme: jest.fn(),
  },
}));

const salonSection = {
  id: 'section-salon',
  companyId: 'salon-company',
  sectionType: 'hero',
  layoutVariant: 'hero1',
  content: {},
  sortOrder: 0,
  isVisible: true,
};

describe('WebsiteService tenant isolation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('prevents reading a section owned by another company', async () => {
    (WebsiteRepository.getSection as jest.Mock).mockResolvedValue(salonSection);

    await expect(
      WebsiteService.getSection('section-salon', 'gym-company', false),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('allows SUPER_ADMIN to read a section across tenants', async () => {
    (WebsiteRepository.getSection as jest.Mock).mockResolvedValue(salonSection);

    await expect(
      WebsiteService.getSection('section-salon', undefined, true),
    ).resolves.toEqual(salonSection);
  });

  it('prevents updating a section owned by another company', async () => {
    (WebsiteRepository.getSection as jest.Mock).mockResolvedValue(salonSection);

    await expect(
      WebsiteService.updateSection('section-salon', { content: { title: 'hacked' } }, 'gym-company', false),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(WebsiteRepository.updateSection).not.toHaveBeenCalled();
  });

  it('strips companyId from section updates so a section cannot be moved', async () => {
    (WebsiteRepository.getSection as jest.Mock).mockResolvedValue(salonSection);
    (WebsiteRepository.updateSection as jest.Mock).mockResolvedValue(salonSection);

    await WebsiteService.updateSection(
      'section-salon',
      { content: { title: 'ok' }, companyId: 'gym-company' } as any,
      'salon-company',
      false,
    );

    expect(WebsiteRepository.updateSection).toHaveBeenCalledWith('section-salon', {
      content: { title: 'ok' },
    });
  });

  it('prevents deleting a section owned by another company', async () => {
    (WebsiteRepository.getSection as jest.Mock).mockResolvedValue(salonSection);

    await expect(
      WebsiteService.deleteSection('section-salon', 'gym-company', false),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(WebsiteRepository.deleteSection).not.toHaveBeenCalled();
  });

  it('prevents reordering sections that belong to another company', async () => {
    (WebsiteRepository.getSection as jest.Mock).mockResolvedValue(salonSection);

    await expect(
      WebsiteService.reorderSections([{ id: 'section-salon', sortOrder: 1 }], 'gym-company', false),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(WebsiteRepository.reorderSections).not.toHaveBeenCalled();
  });

  it('strips companyId from theme updates so a theme cannot be moved', async () => {
    (WebsiteRepository.upsertTheme as jest.Mock).mockResolvedValue({});

    await WebsiteService.updateTheme('salon-company', {
      primaryColor: '#fff',
      companyId: 'gym-company',
    });

    expect(WebsiteRepository.upsertTheme).toHaveBeenCalledWith('salon-company', {
      primaryColor: '#fff',
    });
  });
});
