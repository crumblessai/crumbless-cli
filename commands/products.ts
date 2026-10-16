import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, c, table, info, ok } from '../lib/display.ts';

export async function cmdProducts(slug: string, opts: { action?: string }) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const action = opts.action ?? 'list';
  switch (action) {
    case 'list':
      return listProducts(session.access_token, slug);
    case 'sync':
      return syncProducts(session.access_token, slug);
    default:
      console.error(`Unknown action: ${action}`);
      console.log(`\n  ${c.green('list')}  List products (default)\n  ${c.green('sync')}  Re-import all products from the e-commerce site\n`);
      process.exit(1);
  }
}

async function listProducts(token: string, slug: string) {
  const { products } = await api.listProducts(token, slug);
  section(`Products (${products.length})`);
  if (!products.length) {
    info('No products. Run `crumbless products ' + slug + ' sync` to import them from the site.');
    return;
  }
  // Group by category for a readable overview.
  const byKind = new Map<string, typeof products>();
  for (const p of products) {
    const k = p.kind || 'product';
    (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(p);
  }
  table(
    ['Category', 'Price', 'Img', 'Product'],
    products.map(p => [
      p.kind || '—',
      p.pricing ? `${p.pricing}` : '—',
      p.imageCount > 0 ? String(p.imageCount) : c.red('0'),
      p.title.slice(0, 60),
    ])
  );
  const withImg = products.filter(p => p.imageCount > 0).length;
  console.log(`\n  ${c.dim(`${withImg}/${products.length} with images · ${byKind.size} categoriess`)}`);
  console.log();
}

async function syncProducts(token: string, slug: string) {
  console.log(c.yellow('Re-importing products from the site…'));
  const result = await api.syncProducts(token, slug);
  ok(`${result.synced} products imported from ${result.platform}.`);
}
