import type { BlogPost, ServiceItem } from './types';
import { ALL_CAPTURED_ROUTES } from './routesCatalog';

export function buildRobotsTxt(origin: string): string {
  const base = origin.replace(/\/$/, '');
  return `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${base}/sitemap.xml\n`;
}

function withSlash(slug: string): string {
  if (!slug || slug === '/') return '/';
  return slug.startsWith('/') ? slug : `/${slug}`;
}

export function buildSitemapXml(origin: string, services: ServiceItem[], posts: BlogPost[]): string {
  const base = origin.replace(/\/$/, '');
  const paths = new Set<string>(ALL_CAPTURED_ROUTES);
  for (const service of services) if (service.isPublished) paths.add(withSlash(service.slug));
  for (const post of posts) if (post.isPublished) paths.add(withSlash(post.slug));
  const urls = [...paths]
    .map((path) => `  <url><loc>${base}${path === '/' ? '' : path}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
