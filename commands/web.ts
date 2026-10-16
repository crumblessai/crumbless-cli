import { requireSession } from '../lib/auth.ts';
import { api, type WebArticle } from '../lib/api.ts';
import { section, table, c, info, ok, fail, formatDate, statusBadge } from '../lib/display.ts';
import { resolveByPrefix } from '../lib/select.ts';
import { z } from 'zod';

type Opts = { action: string; status?: string; topic?: string; id?: string };

export async function cmdWeb(slug: string, opts: Opts) {
  const { access_token: t } = await requireSession();

  if (opts.action === 'list') {
    const { articles } = await api.getWeb(t, slug, opts.status);
    section(`Blog articles${opts.status && opts.status !== 'all' ? ` — ${opts.status}` : ''}`);
    if (!articles.length) { info(`No articles. Run: crumbless web ${slug} generate --topic "..."\n`); return; }

    table(
      ['id', 'title', 'status', 'meta', 'date'],
      articles.map((a: WebArticle) => [
        a.id.slice(0, 8),
        a.title.slice(0, 46),
        statusBadge(a.status),
        // The two SEO fields that decide the snippet — missing ones are the common defect.
        `${a.meta_title ? c.green('T') : c.red('T')}${a.meta_description ? c.green('D') : c.red('D')}`,
        formatDate(a.published_at ?? a.scheduled_for ?? a.created_at)
      ])
    );
    info(`\nPublish:   crumbless web ${slug} publish --id <id>`);
    info(`Optimize:  crumbless web ${slug} optimize --id <id>\n`);
    return;
  }

  if (opts.action === 'generate') {
    if (!opts.topic) { fail('--topic "subject" is required'); process.exit(1); }
    info('Generating article (may take a few minutes)…');
    const res = await api.webAction(t, slug, { action: 'generate', topic: opts.topic });
    if (!z.uuid().safeParse(res.articleId).success) { throw new Error('Article generation could not be confirmed. Check saved work before retrying.'); }
    ok(`Article generated as draft — id ${res.articleId}`);
    if (res.retainedResultIds?.length) { info(`Retained enhancements: ${res.retainedResultIds.join(', ')}. Review saved work in Site.`); }
    if (res.warnings?.length) { info('Some enhancements were unavailable. The base draft is saved.'); }
    return;
  }

  if (['publish', 'unpublish', 'delete', 'optimize'].includes(opts.action)) {
    if (!opts.id) { fail('--id <articleId> is required'); process.exit(1); }
    // The table prints short ids — expand the prefix against the live list.
    const { articles } = await api.getWeb(t, slug, 'all');
    const hit = resolveByPrefix(articles, opts.id);
    if (!hit.ok) { fail(hit.reason === 'ambiguous' ? `Ambiguous prefix: ${hit.count} articles` : 'Article not found'); process.exit(1); }
    const matches = [hit.item];

    if (opts.action === 'optimize') info('Optimizing SEO…');
    const res = await api.webAction(t, slug, { action: opts.action, id: matches[0].id, revision: matches[0].publication_revision });
    if (res.retainedResultIds?.length) { info(`Retained enhancements: ${res.retainedResultIds.join(', ')}. Review saved work in Site.`); }
    if (res.warnings?.length) { info('Some enhancements were unavailable. Saved text is retained.'); }
    ok(
      opts.action === 'delete' ? `Deleted: ${matches[0].title}`
      : opts.action === 'optimize' ? `Optimized: ${matches[0].title}`
      : `${matches[0].title} → ${res.status}`
    );
    return;
  }

  fail(`Unknown action: ${opts.action} (list, generate, publish, unpublish, optimize, delete)`);
  process.exit(1);
}
