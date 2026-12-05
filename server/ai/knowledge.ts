import * as portfolio from '../../src/data/portfolio.ts';

export type Source = { id: string; title: string; href: string; text: string };
const publicSections =
  /^(profile|personalInfo|overview|summary|about|experience|projects|skills|skillGroups|skillCategories|technicalSkills|education|certifications|achievements|highlights|caseStudies|projectCapabilities|professionalSummary|professionalHighlights|coreCompetencies|competencies|expertise|technologyStack|techStack|leadership|metrics|stats|languages)(Data|Items|List|Details)?$/i;
const omitted =
  /^(email|phone|mobile|address|contact|location|avatar|image|icon|url|href|link|links|social|socials|password|secret|token|apiKey|className|color|gradient)$/i;
function flatten(value: unknown, depth = 0): string {
  if (depth > 9 || value == null) return '';
  if (typeof value === 'string')
    return value
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[contact omitted]')
      .replace(/(?:\+91[ -]?)?[6-9]\d{9}\b/g, '[contact omitted]')
      .trim();
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value))
    return value
      .map((v) => flatten(v, depth + 1))
      .filter(Boolean)
      .join('\n');
  if (typeof value === 'object')
    return Object.entries(value)
      .filter(([key]) => !omitted.test(key))
      .map(([key, v]) => {
        const text = flatten(v, depth + 1);
        return text ? `${key}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');
  return '';
}
const sectionLabels: Record<string, string> = {
  caseStudies: 'Case study',
  certifications: 'Certification',
  education: 'Education',
  experience: 'Experience',
  projectCapabilities: 'Project capabilities',
  projects: 'Project',
  skillGroups: 'Expertise',
};
const entries = Object.entries(portfolio).filter(([key]) => publicSections.test(key));
const tabNames = Array.isArray(portfolio.tabs)
  ? portfolio.tabs.map(String)
  : ['Overview', 'Experience', 'Projects'];
function destination(key: string): string {
  if (key === 'certifications') return '#education';
  const target =
    tabNames.find((tab) => key.toLowerCase().includes(tab.toLowerCase())) ??
    tabNames.find(
      (tab) => /caseStudies|projectCapabilities/i.test(key) && tab.toLowerCase() === 'projects'
    ) ??
    tabNames.find((tab) => /skill/i.test(key) && tab === 'Expertise');
  return `#${(target ?? 'Overview').toLowerCase()}`;
}
export const sources: Source[] = entries
  .flatMap(([key, value]) => {
    const list =
      key === 'projectCapabilities'
        ? Object.entries(portfolio.projectCapabilities).map(([id, capability]) => ({
            name: portfolio.projects.find((project) => project.id === id)?.name ?? id,
            ...capability,
          }))
        : Array.isArray(value)
          ? value
          : [value];
    return list.flatMap((item, index) => {
      const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const title = [
        record.title,
        record.name,
        record.company,
        record.project,
        record.role,
        record.category,
        record.degree,
      ].find((v) => typeof v === 'string');
      const section = sectionLabels[key] ?? key;
      const label = typeof title === 'string' ? `${section} · ${title}` : section;
      const text = flatten(item);
      if (!text) return [];
      const chunks: Source[] = [];
      let offset = 0;
      while (offset < text.length) {
        const limit = Math.min(offset + 1350, text.length);
        const paragraph = text.lastIndexOf('\n', limit);
        const space = text.lastIndexOf(' ', limit);
        const end =
          limit === text.length
            ? limit
            : paragraph >= offset + 700
              ? paragraph
              : space >= offset + 700
                ? space
                : limit;
        chunks.push({
          id: `${key}-${index}-${chunks.length}`,
          title: label,
          href: destination(key),
          text: text.slice(offset, end).trim(),
        });
        offset = end + Number(/\s/.test(text.charAt(end)));
      }
      return chunks;
    });
  })
  .slice(0, 100);
export function sourceLinks(items: Source[]) {
  return items.map(({ id, title, href }) => ({ id, title, href }));
}
