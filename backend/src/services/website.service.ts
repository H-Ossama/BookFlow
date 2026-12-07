import { WebsiteRepository } from '../repositories/website.repository';
import { NotFoundError } from '../utils/errors';

const DEFAULT_BLUEPRINT = [
  { sectionType: 'navbar', layoutVariant: 'default', content: { logo: '', links: [{ label: 'Home', href: '/' }, { label: 'Services', href: '/services' }, { label: 'About', href: '/about' }, { label: 'Contact', href: '/contact' }] } },
  { sectionType: 'hero', layoutVariant: 'hero1', content: { title: 'Welcome to Your Business', subtitle: 'We provide exceptional services tailored to your needs. Book your appointment today and experience the difference.', buttonText: 'Book Now', buttonLink: '/book', backgroundImage: '' } },
  { sectionType: 'services', layoutVariant: 'cards', content: { title: 'Our Services', subtitle: 'Professional care tailored to you', services: [] } },
  { sectionType: 'booking', layoutVariant: 'default', content: { title: 'Book an Appointment', subtitle: 'Choose your service and pick a time that works for you.', buttonText: 'Book Now' } },
  { sectionType: 'gallery', layoutVariant: 'grid', content: { title: 'Our Work', subtitle: 'Take a look at what we do', images: [] } },
  { sectionType: 'testimonials', layoutVariant: 'cards', content: { title: 'What Our Clients Say', subtitle: 'Hear from our satisfied customers', testimonials: [] } },
  { sectionType: 'contact', layoutVariant: 'default', content: { title: 'Get in Touch', subtitle: 'We would love to hear from you', address: '', phone: '', email: '', showForm: true } },
  { sectionType: 'footer', layoutVariant: 'default', content: { description: 'Your trusted partner for exceptional service.', copyright: '', showPoweredBy: true } },
];

export class WebsiteService {
  static async getSections(companyId: string) {
    let sections = await WebsiteRepository.getSections(companyId);
    if (sections.length === 0) {
      sections = await WebsiteService.createBlueprint(companyId);
    }
    return sections;
  }

  static async createBlueprint(companyId: string) {
    const created = [];
    for (let i = 0; i < DEFAULT_BLUEPRINT.length; i++) {
      const section = DEFAULT_BLUEPRINT[i];
      const created_section = await WebsiteRepository.createSection({
        companyId,
        sectionType: section.sectionType,
        layoutVariant: section.layoutVariant,
        content: section.content,
        sortOrder: i,
      });
      created.push(created_section);
    }
    return created;
  }

  private static assertSectionAccess(
    section: { companyId: string } | null,
    companyId: string | undefined,
    isSuperAdmin: boolean,
  ) {
    if (!section) throw new NotFoundError('Section not found');
    if (!isSuperAdmin && section.companyId !== companyId) {
      throw new NotFoundError('Section not found');
    }
    return section;
  }

  static async getSection(id: string, companyId?: string, isSuperAdmin = false) {
    const section = await WebsiteRepository.getSection(id);
    return WebsiteService.assertSectionAccess(section, companyId, isSuperAdmin);
  }

  static async createSection(companyId: string, data: {
    sectionType: string;
    layoutVariant?: string;
    content?: any;
  }) {
    return WebsiteRepository.createSection({
      companyId,
      sectionType: data.sectionType,
      layoutVariant: data.layoutVariant,
      content: data.content || {},
    });
  }

  static async updateSection(id: string, data: {
    layoutVariant?: string;
    content?: any;
    sortOrder?: number;
    isVisible?: boolean;
  }, companyId?: string, isSuperAdmin = false) {
    await WebsiteService.getSection(id, companyId, isSuperAdmin);
    const cleanData: Record<string, any> = {};
    if (data.layoutVariant !== undefined) cleanData.layoutVariant = data.layoutVariant;
    if (data.content !== undefined) cleanData.content = data.content;
    if (data.sortOrder !== undefined) cleanData.sortOrder = data.sortOrder;
    if (data.isVisible !== undefined) cleanData.isVisible = data.isVisible;
    return WebsiteRepository.updateSection(id, cleanData);
  }

  static async deleteSection(id: string, companyId?: string, isSuperAdmin = false) {
    await WebsiteService.getSection(id, companyId, isSuperAdmin);
    return WebsiteRepository.deleteSection(id);
  }

  static async reorderSections(
    updates: { id: string; sortOrder: number }[],
    companyId?: string,
    isSuperAdmin = false,
  ) {
    if (!isSuperAdmin) {
      for (const update of updates) {
        await WebsiteService.getSection(update.id, companyId, isSuperAdmin);
      }
    }
    return WebsiteRepository.reorderSections(updates);
  }

  // Theme
  static async getTheme(companyId: string) {
    const theme = await WebsiteRepository.getTheme(companyId);
    if (theme) return theme;
    return WebsiteRepository.upsertTheme(companyId, {});
  }

  static async updateTheme(companyId: string, data: any) {
    const allowed = [
      'primaryColor', 'secondaryColor', 'accentColor', 'backgroundColor',
      'textColor', 'fontFamily', 'borderRadius', 'buttonStyle', 'animationStyle',
    ];
    const cleanData: Record<string, any> = {};
    for (const key of allowed) {
      if (data[key] !== undefined) cleanData[key] = data[key];
    }
    return WebsiteRepository.upsertTheme(companyId, cleanData);
  }

  static async getFullWebsite(companyId: string) {
    const [sections, theme] = await Promise.all([
      WebsiteService.getSections(companyId),
      WebsiteService.getTheme(companyId),
    ]);
    return { sections, theme };
  }
}
