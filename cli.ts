#!/usr/bin/env bun
import { Command } from 'commander';
import { loadEnv, assertEnv } from './lib/config.ts';

await loadEnv();

const program = new Command();

// Validate required env vars before any command runs (not before --help).
program.hook('preAction', () => assertEnv());

program
  .name('crumbless')
  .description('Manage Crumbless from the command line — social media AI autopilot')
  .version('0.1.4')
  .addHelpText('after', `
Examples:
  $ crumbless brands                   List all brands
  $ crumbless dashboard my-brand       Full dashboard
  $ crumbless approve my-brand --all   Approve all pending posts
  $ crumbless seo my-brand             SEO grade, initiatives, technical audit
  $ crumbless geo my-brand             AI visibility, share of voice, citations
  $ crumbless keywords my-brand        Keyword strategy and opportunities
  $ crumbless web my-brand             Blog articles (drafts + published)

Full documentation: https://github.com/crumblessai/crumbless-cli
`);

program
  .command('login')
  .description('Sign in to Crumbless (default: opens the browser)')
  .option('--email <email>', 'email for non-interactive login (requires --password or --password-stdin)')
  .option('--password <password>', 'password for non-interactive login (requires --email)')
  .option('--password-stdin', 'read the password from stdin, keeping it out of shell history and the process list')
  .action(async (options) => {
    const { cmdLogin } = await import('./commands/login.ts');
    await cmdLogin(options);
  });

program
  .command('logout')
  .description('Sign out of Crumbless')
  .action(async () => {
    const { cmdLogout } = await import('./commands/logout.ts');
    await cmdLogout();
  });

program
  .command('brands')
  .description('List all brands with status and autopilot')
  .action(async () => {
    const { cmdBrands } = await import('./commands/brands.ts');
    await cmdBrands();
  });

program
  .command('status <slug>')
  .description('Detailed brand status (pending posts, quota, latest runs)')
  .action(async (slug: string) => {
    const { cmdStatus } = await import('./commands/status.ts');
    await cmdStatus(slug);
  });

program
  .command('health')
  .description('Check API health (Supabase, Gemini, Zernio)')
  .action(async () => {
    const { cmdHealth } = await import('./commands/health.ts');
    await cmdHealth();
  });

program
  .command('approve <slug>')
  .description('Approve and publish a brand\'s pending posts')
  .option('--all', 'Approve without asking for confirmation')
  .option('--dry', 'Show the posts without approving them')
  .action(async (slug: string, opts: { all?: boolean; dry?: boolean }) => {
    const { cmdApprove } = await import('./commands/approve.ts');
    await cmdApprove(slug, opts);
  });

program
  .command('analytics <slug>')
  .description('Brand analytics: engagement, top posts, recent activity')
  .action(async (slug: string) => {
    const { cmdAnalytics } = await import('./commands/analytics.ts');
    await cmdAnalytics(slug);
  });

program
  .command('plan <slug> [action]')
  .description('Editorial plan: show, propose, revise, approve, discard, save-brief, replan')
  .option('--feedback <text>', 'Feedback for the revision')
  .option('--week <n>', 'Week index (0-3)', parseInt)
  .option('--brief <text>', 'Brief for the week')
  .option('--products <list>', 'Products to feature (exact names, comma-separated)')
  .option('--clear-products', 'Clear the week\'s featured products (the AI chooses freely)')
  .action(async (slug: string, action: string | undefined, opts: Record<string, string | number | boolean>) => {
    const { cmdPlan } = await import('./commands/plan.ts');
    await cmdPlan(slug, { action: action ?? 'show', ...opts as any });
  });

program
  .command('dashboard <slug>')
  .description('Full brand dashboard: stats, pipeline, autopilot status')
  .action(async (slug: string) => {
    const { cmdDashboard } = await import('./commands/dashboard.ts');
    await cmdDashboard(slug);
  });

program
  .command('weekly-plan <slug> [action]')
  .description('Weekly plan: show, plan (generate seeds), produce (generate posts), render (generate images)')
  .option('--week <n>', 'Week number (0-3)', parseInt)
  .option('--verbose', 'Show the image review QC verdict (with render)')
  .action(async (slug: string, action: string | undefined, opts: { week?: number; verbose?: boolean }) => {
    const { cmdWeeklyPlan } = await import('./commands/weekly-plan.ts');
    await cmdWeeklyPlan(slug, { action: action ?? 'show', ...opts });
  });

program
  .command('products <slug> [action]')
  .description('Products: list, sync (re-import from the e-commerce site)')
  .action(async (slug: string, action: string | undefined) => {
    const { cmdProducts } = await import('./commands/products.ts');
    await cmdProducts(slug, { action: action ?? 'list' });
  });

program
  .command('people <slug> [action]')
  .description('People: list, add (--name --gender …), remove (--id)')
  .option('--name <text>', 'Person name')
  .option('--role <text>', 'Role')
  .option('--description <text>', 'Description')
  .option('--gender <g>', 'Gender (female/male)')
  .option('--ageRange <range>', 'Age range (e.g. 26-35)')
  .option('--kind <kind>', 'ai (generates a photo) or real (default)')
  .option('--consent', 'Confirm you have the real person\'s consent (required for --kind real)')
  .option('--id <id>', 'Person ID (for remove)')
  .action(async (slug: string, action: string | undefined, opts: Record<string, string> & { consent?: boolean }) => {
    const { cmdPeople } = await import('./commands/people.ts');
    await cmdPeople(slug, { action: action ?? 'list', ...opts as any });
  });

program
  .command('gtm <slug>')
  .description('GTM Roadmap: growth phases, KPIs, platform strategy')
  .action(async (slug: string) => {
    const { cmdGtm } = await import('./commands/gtm.ts');
    await cmdGtm(slug);
  });

program
  .command('studio <slug> [action]')
  .description('Studio: view and manage the knowledge base, brand kit, people and competitors')
  .option('--about <text>', 'Brand description (kit-update)')
  .option('--category <text>', 'Brand category (kit-update)')
  .option('--audience <text>', 'Target audience (kit-update)')
  .option('--style <text>', 'Visual style (kit-update)')
  .option('--language <lang>', 'Post language (kit-update)')
  .option('--colors <hex>', 'Comma-separated brand colors (colors)')
  .option('--name <name>', 'Person/competitor name')
  .option('--role <role>', 'Person role')
  .option('--description <text>', 'Person description')
  .option('--kind <kind>', 'Kind: real|ai (people) or direct|indirect (competitors)')
  .option('--gender <gender>', 'AI person gender: female|male|non-binary')
  .option('--ageRange <range>', 'AI age range: 18-25|26-35|36-50|50+')
  .option('--vibe <vibe>', 'AI style: professional|casual|luxury|sporty|creative|natural')
  .option('--consent', 'Confirm you have the real person\'s consent (people-add)')
  .option('--title <title>', 'Note title (add-note)')
  .option('--text <text>', 'Note text (add-note)')
  .option('--website <url>', 'Competitor website')
  .option('--compKind <kind>', 'Competitor kind: direct|indirect')
  .option('--rationale <text>', 'Competitor rationale')
  .option('--id <uuid>', 'ID to delete (people-delete, delete-doc, delete-competitor)')
  .action(async (slug: string, action: string | undefined, opts: Record<string, string> & { consent?: boolean }) => {
    const { cmdStudio } = await import('./commands/studio.ts');
    await cmdStudio(slug, { action: action ?? 'show', ...opts });
  });

program
  .command('voice <slug>')
  .description('Voice: tone, register, per-platform rules, banned words')
  .action(async (slug: string) => {
    const { cmdVoice } = await import('./commands/voice.ts');
    await cmdVoice(slug);
  });

program
  .command('content <slug>')
  .description('Content Library: all posts, filterable by status')
  .option('--status <status>', 'Filter by status: all, pending_user, approved, scheduled, published, failed')
  .option('--clear <status>', 'Bulk-delete posts with this status (e.g. pending_user)')
  .action(async (slug: string, opts: { status?: string; clear?: string }) => {
    const { cmdContent } = await import('./commands/content.ts');
    await cmdContent(slug, opts);
  });

program
  .command('calendar <slug>')
  .description('Monthly calendar of scheduled posts')
  .option('--month <YYYY-MM>', 'Month to show (default: current month)')
  .action(async (slug: string, opts: { month?: string }) => {
    const { cmdCalendar } = await import('./commands/calendar.ts');
    await cmdCalendar(slug, opts);
  });

program
  .command('post <slug> <postId> [action]')
  .description('Single post: show, edit, regenerate, slide, reorder, video, render, approve, publish, reject, reschedule')
  .option('--caption <text>', 'New caption')
  .option('--title <text>', 'Title (Reddit, carousel, link post)')
  .option('--link <url>', 'Link post URL ("" to remove it)')
  .option('--subreddit <name>', 'Target subreddit')
  .option('--firstComment <text>', 'First comment (hashtags / CTA)')
  .option('--imagePrompt <text>', 'New image prompt')
  .option('--media <url>', 'Media URL ("" to make it text-only)')
  .option('--format <format>', 'single_image | carousel | text_post | link_post | video')
  .option('--platforms <list>', 'Platforms (comma-separated)')
  .option('--platformCaption <pair>', 'Per-platform caption: x="text" (repeatable)', (v: string, acc: string[]) => [...acc, v], [] as string[])
  .option('--contentType <type>', 'Content type')
  .option('--slot <datetime>', 'Slot date/time')
  .option('--product <name>', 'Associated product')
  .option('--scheduledFor <datetime>', 'New scheduled date (reschedule)')
  .option('--instruction <text>', 'What to change (regenerate, slide, video)')
  .option('--prompt <text>', 'Full replacement prompt (regenerate, slide)')
  .option('--index <n>', 'Slide index, 0 = cover (slide)')
  .option('--order <list>', 'New slide order, e.g. "0,2,1" (reorder)')
  .option('--duration <seconds>', 'Clip duration in seconds (video)')
  .option('--script <text>', 'Spoken/on-screen line, trimmed to the duration (video)')
  .option('--aspectRatio <ratio>', '9:16 | 1:1 | 16:9 | 4:3 | 3:4 | 21:9 (video)')
  .action(async (slug: string, postId: string, action: string | undefined, opts: Record<string, unknown>) => {
    const { cmdPost } = await import('./commands/post.ts');
    await cmdPost(slug, postId, { action: action ?? 'show', ...opts as any });
  });

program
  .command('seo <slug> [action]')
  .description('SEO: show, run (technical audit), plan, more (more initiatives), asset --id, article --id')
  .option('--id <id>', 'Initiative ID (the prefix shown in the table is enough)')
  .option('--guidance <text>', 'Guidance for new initiatives (more)')
  .action(async (slug: string, action: string | undefined, opts: { id?: string; guidance?: string }) => {
    const { cmdSeo } = await import('./commands/seo.ts');
    await cmdSeo(slug, { action: action ?? 'show', ...opts });
  });

program
  .command('geo <slug> [action]')
  .description('GEO: show (share of voice, citations), run (audit), fix (generate artifacts), results (read-only retrieval)')
  .action(async (slug: string, action: string | undefined) => {
    const { cmdGeo } = await import('./commands/geo.ts');
    await cmdGeo(slug, { action: action ?? 'show' });
  });

program
  .command('keywords <slug> [action]')
  .description('Keyword strategy: show, refresh (re-run the research)')
  .action(async (slug: string, action: string | undefined) => {
    const { cmdKeywords } = await import('./commands/keywords.ts');
    await cmdKeywords(slug, { action: action ?? 'show' });
  });

program
  .command('web <slug> [action]')
  .description('Blog: list, generate --topic, publish/unpublish/optimize/delete --id')
  .option('--status <status>', 'Filter: all, draft, scheduled, published', 'all')
  .option('--topic <text>', 'Article topic (generate)')
  .option('--id <id>', 'Article ID (the prefix shown in the table is enough)')
  .action(async (slug: string, action: string | undefined, opts: { status?: string; topic?: string; id?: string }) => {
    const { cmdWeb } = await import('./commands/web.ts');
    await cmdWeb(slug, { action: action ?? 'list', ...opts });
  });

program
  .command('ads <slug>')
  .description('Ads via Zernio: list, propose boosts, approve spend, create standalone')
  .option('--propose', 'Create boost proposals from the best organic posts')
  .option('--approve <id>', 'Approve and launch a proposed campaign (spends budget)')
  .option('--reject <id>', 'Reject a proposal')
  .option('--duplicate <id>', 'Duplicate a live campaign (copy is paused, then approve)')
  .option('--delete <id>', 'Delete a campaign on the platform (history is kept)')
  .option('--pause <id>', 'Pause an active campaign')
  .option('--resume <id>', 'Resume a paused campaign')
  .option('--ad <adId>', 'Single creative: with --pause/--resume it acts on that ad only')
  .option('--sync', 'Sync ad accounts and metrics from Zernio')
  .option('--budget <amount>', 'Daily budget (with --approve or --create)')
  .option('--create', 'Create a standalone proposal (needs --name --headline)')
  .option('--platform <platform>', 'metaads|googleads|tiktokads|linkedinads|xads|pinterestads', 'metaads')
  .option('--name <name>', 'Campaign name (--create)')
  .option('--headline <text>', 'Headline creative (--create)')
  .option('--body <text>', 'Body creative (--create)')
  .option('--url <url>', 'Landing page (--create)')
  .option('--image <url>', 'Image URL (--create)')
  .option('--goal <goal>', 'engagement|traffic|awareness|…')
  .action(async (slug: string, opts) => {
    const { cmdAds } = await import('./commands/ads.ts');
    await cmdAds(slug, opts);
  });

program
  .command('upgrade <slug>')
  .description('Upgrade your plan — opens the checkout page in the browser')
  .action(async (slug: string) => {
    const { cmdUpgrade } = await import('./commands/upgrade.ts');
    await cmdUpgrade(slug);
  });

program
  .command('update')
  .description('Update the Crumbless CLI to the latest version')
  .action(async () => {
    const { cmdUpdate } = await import('./commands/update.ts');
    await cmdUpdate();
  });

program
  .command('ai <slug>')
  .description('Chat with the Crumbless AI — everything the web chatbot does, from the CLI')
  .option('--message <text>', 'Message to send to the AI')
  .option('--pipe', 'Raw output (for AI agents)')
  .action(async (slug: string, opts: { message?: string; pipe?: boolean }) => {
    const { cmdAi } = await import('./commands/ai.ts');
    await cmdAi(slug, opts);
  });

// Bare `crumbless` greets instead of dumping the full command list.
if (process.argv.length <= 2) {
  const { cmdWelcome } = await import('./commands/welcome.ts');
  await cmdWelcome(program.version() ?? '');
} else {
  program.parse();
}
