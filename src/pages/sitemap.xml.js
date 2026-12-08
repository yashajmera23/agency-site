// Built at deploy time, so new niche pages join the sitemap on their own.
// The /work/ concept sites are indexed too (Yash, 30 Nov 2026); demo, docs, support and 404 stay out.
import { niches } from '../data/niches.js';

export function GET({ site }) {
  const today = new Date().toISOString().slice(0, 10);
  const pages = [['/', '1.0'], ...niches.map((n) => [`/${n.slug}/`, '0.8']), ...['orrel', 'saltera', 'sublevel', 'tidewater'].map((w) => [`/work/${w}/`, '0.6']), ['/pricing/', '0.8'], ['/care-plans/', '0.7'], ['/white-label/', '0.7'], ['/privacy/', '0.3']];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, pr]) => `  <url><loc>${new URL(p, site).href}</loc><lastmod>${today}</lastmod><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
}
