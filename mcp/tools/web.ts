import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { api } from '../../lib/api.ts';
import { resolveArticle, withAuth } from '../util.ts';

const slug = z.string().min(1).describe('Brand URL slug');

export function registerWebTools(server: McpServer) {
  server.registerTool(
    'get_seo',
    {
      title: 'SEO overview',
      description: 'Tech score, search performance, SEO grade and initiatives.',
      inputSchema: z.object({ slug }),
      annotations: { readOnlyHint: true },
    },
    async ({ slug }) => withAuth((token) => api.getSeo(token, slug)),
  );

  server.registerTool(
    'seo_action',
    {
      title: 'SEO action',
      description:
        'Run SEO actions: run (tech audit), plan, more, asset, article. For asset/article pass initiativeId. Assets return saved IDs, retained output and warnings. Use get_geo_results before regenerating incomplete work.',
      inputSchema: z.object({
        slug,
        action: z.enum(['run', 'plan', 'more', 'asset', 'article']),
        initiativeId: z.string().optional(),
        guidance: z.string().optional().describe('Optional guidance when action=more'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ slug, action, initiativeId, guidance }) =>
      withAuth((token) => api.seoAction(token, slug, { action, initiativeId, guidance })),
  );

  server.registerTool(
    'get_geo',
    {
      title: 'GEO overview',
      description: 'AI visibility: share of voice, citations, ready fixes.',
      inputSchema: z.object({ slug }),
      annotations: { readOnlyHint: true },
    },
    async ({ slug }) => withAuth((token) => api.getGeo(token, slug)),
  );

  server.registerTool(
    'get_geo_results',
    {
      title: 'Retained GEO and SEO output',
      description: 'Read original saved candidates and retained artifact results. Does not generate, project or spend credits.',
      inputSchema: z.object({ slug, beforeId: z.uuid().optional(), beforeAt: z.string().optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ slug, beforeId, beforeAt }) => withAuth(token => api.geoResults(token, slug,
      beforeId && beforeAt ? { id: beforeId, created_at: beforeAt } : undefined)),
  );

  server.registerTool(
    'recover_geo_output',
    {
      title: 'Save original retained GEO output',
      description: 'Retry only the original actor’s privately retained storage request. Does not generate or repeat provider work. Missing original custody is refused.',
      inputSchema: z.object({ slug, resultId: z.uuid() }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ slug, resultId }) => withAuth(token => api.geoRecover(token, slug, resultId)),
  );

  server.registerTool(
    'geo_action',
    {
      title: 'GEO action',
      description: 'Run GEO citation audit or generate fix artifacts. Generation returns saved IDs, retained results and warnings. Read retained output before repeating incomplete work.',
      inputSchema: z.object({
        slug,
        action: z.enum(['audit', 'fix']),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ slug, action }) => withAuth((token) => api.geoAction(token, slug, action)),
  );

  server.registerTool(
    'get_keywords',
    {
      title: 'Keywords',
      description: 'Keyword strategy: volume, difficulty, opportunity, action.',
      inputSchema: z.object({ slug }),
      annotations: { readOnlyHint: true },
    },
    async ({ slug }) => withAuth((token) => api.getKeywords(token, slug)),
  );

  server.registerTool(
    'refresh_keywords',
    {
      title: 'Refresh keywords',
      description: 'Regenerate keyword research for the brand.',
      inputSchema: z.object({ slug }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ slug }) => withAuth((token) => api.refreshKeywords(token, slug)),
  );

  server.registerTool(
    'list_articles',
    {
      title: 'List blog articles',
      description: 'List web/blog articles. status: draft, scheduled, published, or all.',
      inputSchema: z.object({
        slug,
        status: z.enum(['draft', 'scheduled', 'published', 'all']).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ slug, status }) => withAuth((token) => api.getWeb(token, slug, status)),
  );

  server.registerTool(
    'generate_article',
    {
      title: 'Generate article',
      description: 'Generate a blog article draft from a topic.',
      inputSchema: z.object({
        slug,
        topic: z.string().min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ slug, topic }) =>
      withAuth((token) => api.webAction(token, slug, { action: 'generate', topic })),
  );

  server.registerTool(
    'optimize_article',
    {
      title: 'Optimize article',
      description: 'Rewrite an article for SEO (meta title/description included). id accepts a short prefix.',
      inputSchema: z.object({
        slug,
        id: z.string().min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ slug, id }) =>
      withAuth(async (token) => {
        const article = await resolveArticle(token, slug, id);
        return {
          id: article.id,
          ...(await api.webAction(token, slug, { action: 'optimize', id: article.id,revision:article.publication_revision })),
        };
      }),
  );

  server.registerTool(
    'publish_article',
    {
      title: 'Publish article',
      description: 'Publish a blog article. id accepts a short prefix.',
      inputSchema: z.object({
        slug,
        id: z.string().min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ slug, id }) =>
      withAuth(async (token) => {
        const article = await resolveArticle(token, slug, id);
        return {
          id: article.id,
          ...(await api.webAction(token, slug, { action: 'publish', id: article.id, revision: article.publication_revision })),
        };
      }),
  );

  server.registerTool(
    'unpublish_article',
    {
      title: 'Unpublish article',
      description: 'Unpublish a blog article. id accepts a short prefix.',
      inputSchema: z.object({
        slug,
        id: z.string().min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ slug, id }) =>
      withAuth(async (token) => {
        const article = await resolveArticle(token, slug, id);
        return {
          id: article.id,
          ...(await api.webAction(token, slug, { action: 'unpublish', id: article.id, revision: article.publication_revision })),
        };
      }),
  );

  server.registerTool(
    'delete_article',
    {
      title: 'Delete article',
      description: 'Delete a blog article. id accepts a short prefix.',
      inputSchema: z.object({
        slug,
        id: z.string().min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ slug, id }) =>
      withAuth(async (token) => {
        const article = await resolveArticle(token, slug, id);
        return {
          id: article.id,
          ...(await api.webAction(token, slug, { action: 'delete', id: article.id, revision: article.publication_revision })),
        };
      }),
  );

  server.registerTool(
    'get_ads',
    {
      title: 'Ads overview',
      description: 'Ad campaigns summary, candidates, and connected ad accounts.',
      inputSchema: z.object({ slug }),
      annotations: { readOnlyHint: true },
    },
    async ({ slug }) => withAuth((token) => api.getAds(token, slug)),
  );

  server.registerTool(
    'ads_action',
    {
      title: 'Ads action',
      description:
        'Run an ads action. Common actions: sync, propose, create, reject, pause, resume, toggle, duplicate, delete. Pass campaignId; for a single creative add adId (and next active|paused for toggle). duplicate creates a paused copy as a new proposal; approve it to launch. Pass extra fields as needed.',
      inputSchema: z.object({
        slug,
        action: z.string().min(1),
        campaignId: z.string().optional(),
        extra: z.record(z.string(), z.unknown()).optional().describe('Additional action payload fields'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ slug, action, campaignId, extra }) =>
      withAuth((token) =>
        api.adsAction(token, slug, { action, campaignId, ...(extra ?? {}) }),
      ),
  );

  server.registerTool(
    'chat',
    {
      title: 'Crumbless AI chat',
      description:
        'Natural-language assistant with full read/write access to the brand (same as the web chatbot / `crumbless ai`). Prefer specific tools for deterministic ops; use chat for multi-step or exploratory work.',
      inputSchema: z.object({
        slug,
        message: z.string().min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    async ({ slug, message }) =>
      withAuth(async (token) => {
        const reply = await api.chat(token, slug, message);
        return { reply };
      }),
  );
}
