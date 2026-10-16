import { afterEach, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const command = new URL('./web.ts', import.meta.url).href;
const id = '44444444-4444-4444-8444-444444444444';
const resultId = '55555555-5555-4555-8555-555555555555';
let homes: readonly string[] = [];
afterEach(() => { for (const home of homes) { rmSync(home, { recursive: true, force: true }); } homes = []; });

function runWeb(action: string, response: Record<string, unknown>, status = 200) {
  const home = mkdtempSync(join(tmpdir(), 'crumbless-cli-web-')); homes = [...homes, home];
  const config = join(home, '.config', 'crumbless'); mkdirSync(config, { recursive: true });
  writeFileSync(join(config, 'session.json'), JSON.stringify({ access_token: 'fixture-token', refresh_token: 'fixture-refresh',
    expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id, email: 'fixture@example.invalid' } }));
  const script = `
    let posts = 0;
    globalThis.fetch = async (input, options) => {
      const url = new URL(String(input));
      if (url.origin !== 'https://cli-web.invalid.test' || url.pathname !== '/api/v1/brands/fixture/web'
        || options?.headers?.Authorization !== 'Bearer fixture-token') { throw new Error('Unexpected request'); }
      if (options.method !== 'POST') {
        return Response.json({articles:[{id:${JSON.stringify(id)},title:'Saved article',publication_revision:7}]});
      }
      posts += 1;
      const body = JSON.parse(options.body);
      if (['publish','unpublish','delete','optimize'].includes(body.action) && (body.id !== ${JSON.stringify(id)} || body.revision !== 7)) {
        throw new Error('Lost selected revision');
      }
      return Response.json(${JSON.stringify(response)}, {status:${status}});
    };
    const {cmdWeb} = await import(${JSON.stringify(command)});
    try { await cmdWeb('fixture', {action:${JSON.stringify(action)},topic:'Explicit topic',id:'44444444'}); }
    catch (error) { console.error(error.message); process.exitCode=1; }
    console.log('writes='+posts);
  `;
  const result = spawnSync(process.execPath, ['--eval', script], { cwd: home,
    env: { HOME: home, PATH: process.env.PATH ?? '', PUBLIC_APP_URL: 'https://cli-web.invalid.test', NO_COLOR: '1', TERM: 'dumb' },
    encoding: 'utf8', timeout: 5000 });
  expect(result.error).toBeUndefined();
  return { status: result.status, text: `${result.stdout}\n${result.stderr}` };
}

test.each(['publish', 'unpublish', 'delete', 'optimize'])('forwards the selected revision for %s without replay', action => {
  const result = runWeb(action, { ok: true, status: action === 'delete' ? 'deleted' : action === 'publish' ? 'published' : 'draft' });
  expect(result.status).toBe(0); expect(result.text).toContain('writes=1'); expect(result.text).not.toContain('Lost selected revision');
});
test('keeps the saved article ID separate from retained enhancement warnings', () => {
  const result = runWeb('generate', { ok: true, articleId: id, retainedResultIds: [resultId], warnings: ['images_unavailable'] });
  expect(result.status).toBe(0); expect(result.text).toContain(id); expect(result.text).toContain(resultId);
  expect(result.text).toContain('Some enhancements were unavailable'); expect(result.text).toContain('writes=1');
});
test('reports a retained-only response as review work, not successful generation', () => {
  const result = runWeb('generate', { error: 'blog_article_result_retained', articleResultId: resultId }, 409);
  expect(result.status).toBe(1); expect(result.text).toContain(resultId); expect(result.text).not.toContain('Article generated as draft');
  expect(result.text).toContain('writes=1');
});
test('never prints a saved article from an empty successful HTTP response', () => {
  const result = runWeb('generate', {});
  expect(result.status).toBe(1); expect(result.text).not.toContain('Article generated as draft');
});
