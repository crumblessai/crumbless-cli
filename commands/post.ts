import { requireSession } from '../lib/auth.ts';
import { api, type PostPatch, type PostState } from '../lib/api.ts';
import { c, ok, warn, info, fail, table } from '../lib/display.ts';
import { parseKeyValuePairs } from '../lib/select.ts';

type Opts = {
  action?: string;
  caption?: string; imagePrompt?: string; platforms?: string; contentType?: string;
  format?: string; slot?: string; product?: string; scheduledFor?: string;
  title?: string; link?: string; subreddit?: string; firstComment?: string;
  media?: string; platformCaption?: string[];
  instruction?: string; prompt?: string; index?: string; order?: string;
  duration?: string; script?: string; aspectRatio?: string;
};

export async function cmdPost(slug: string, postId: string, opts: Opts) {
  const { access_token: t } = await requireSession();
  const action = opts.action ?? 'show';

  switch (action) {
    case 'show': return showPost(t, slug, postId);
    case 'edit': return editPost(t, slug, postId, opts);
    case 'approve': return api.approvePost(t, slug, postId).then(() => ok('Post approved and scheduled.'));
    case 'reject': return api.deletePost(t, slug, postId).then(() => ok('Post deleted.'));
    case 'publish': return publishNow(t, slug, postId);
    case 'reschedule': return reschedulePost(t, slug, postId, opts.scheduledFor);
    case 'render': return renderImage(t, slug, postId);
    case 'regenerate': return regenerate(t, slug, postId, opts);
    case 'slide': return editSlide(t, slug, postId, opts);
    case 'reorder': return reorder(t, slug, postId, opts);
    case 'video': return makeVideo(t, slug, postId, opts);
    default:
      fail(`Unknown action: ${action}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`
${c.bold('Post actions:')}

  ${c.green('show')}                    Post details — text, media, carousel slides

  ${c.green('edit')}                    Edit fields (no render, no credits)
    --caption "..."             Caption
    --title "..."               Title (Reddit, carousel, link post)
    --link "https://..."        Link post URL ("" to remove it)
    --subreddit "r/..."         Target subreddit
    --firstComment "..."        First comment (hashtags / CTA)
    --imagePrompt "..."         Image prompt
    --media "https://..."       Media URL ("" to make it text-only)
    --format carousel           single_image | carousel | text_post | link_post | video
    --platforms "ig,linkedin"   Cross-post platforms
    --platformCaption x="..."   Caption for one platform (repeatable)
    --slot "2026-06-20T10:00"   Time slot
    --product "Name"            Associated product

  ${c.green('regenerate')}              Regenerate the image ${c.dim('(single-image posts — costs a render)')}
    --instruction "warmer background"
    --prompt "..."              Full replacement prompt (instead of refine)

  ${c.green('slide')}                   Regenerate ONE carousel slide ${c.dim('(costs a render)')}
    --index 2                   Slide to change (0 = cover)
    --instruction "..."         What to change
    --prompt "..."              Full replacement prompt

  ${c.green('reorder')}                 Reorder / delete slides ${c.dim('(no render)')}
    --order "0,2,1"             New order by index; omit an index to delete it

  ${c.green('video')}                   Animate the cover into a clip ${c.dim('(uses the month\'s video budget)')}
    --duration 6                Seconds (1-15, default from the brand)
    --script "..."              Spoken/on-screen line, trimmed to the duration
    --instruction "..."         Clip direction (camera, movement, mood)
    --aspectRatio 9:16          9:16 | 1:1 | 16:9 | 4:3 | 3:4 | 21:9
    ${c.dim('Also works to retry a failed video that stayed a photo.')}

  ${c.green('render')}                  Generate the missing image from the prompt
  ${c.green('approve')}                 Approve and schedule
  ${c.green('publish')}                 Publish now
  ${c.green('reject')}                  Delete (pending only)
  ${c.green('reschedule')}              Reschedule  --scheduledFor "2026-06-20T10:00"
`);
}

async function showPost(t: string, slug: string, postId: string) {
  const s: PostState = await api.getPostMedia(t, slug, postId);

  const kind = s.is_carousel ? `carousel · ${s.slide_count} slides`
    : s.text_only ? (s.link_url ? 'link post' : 'text post')
    : s.format === 'video' ? 'video' : 'single image';

  console.log(`
${c.bold('Post')} ${c.dim(postId)}  ${c.cyan(kind)}

  Status:      ${s.status}
  Platform:    ${s.platform ?? '—'}${s.platforms?.length ? c.dim(` (+ ${s.platforms.join(', ')})`) : ''}
  Format:      ${s.format ?? '—'}${s.content_type ? c.dim(` / ${s.content_type}`) : ''}`);

  if (s.title) console.log(`  Title:       ${s.title}`);
  if (s.link_url) console.log(`  Link:        ${s.link_url}`);
  if (s.subreddit) console.log(`  Subreddit:   ${s.subreddit}`);
  console.log(`  Caption:     ${s.caption ?? c.dim('—')}`);
  if (s.first_comment) console.log(`  1st comment: ${s.first_comment}`);
  if (!s.is_carousel) {
    console.log(`  Media:       ${s.media_url ?? c.dim('— (no image)')}`);
    if (s.image_prompt) console.log(`  Prompt:      ${c.dim(s.image_prompt.slice(0, 120))}`);
  }
  console.log();

  if (s.slides?.length) {
    table(
      ['#', 'img', 'prompt'],
      s.slides.map((sl) => [
        sl.index === 0 ? `${sl.index} ${c.dim('(cover)')}` : String(sl.index),
        sl.has_image ? c.green('✓') : c.red('✗'),
        (sl.image_prompt ?? '—').slice(0, 60)
      ])
    );
    info(`\nEdit a slide: crumbless post ${slug} ${postId} slide --index 1 --instruction "..."`);
    info(`Reorder:      crumbless post ${slug} ${postId} reorder --order "0,2,1"\n`);
  }
}

async function editPost(t: string, slug: string, postId: string, opts: Opts) {
  const patch: PostPatch = {};
  if (opts.caption !== undefined) patch.caption = opts.caption;
  if (opts.title !== undefined) patch.title = opts.title;
  if (opts.imagePrompt !== undefined) patch.image_prompt = opts.imagePrompt;
  if (opts.contentType !== undefined) patch.content_type = opts.contentType;
  if (opts.format !== undefined) patch.format = opts.format;
  if (opts.slot !== undefined) patch.slot = opts.slot;
  if (opts.product !== undefined) patch.product_name = opts.product;
  if (opts.firstComment !== undefined) patch.first_comment = opts.firstComment;
  if (opts.subreddit !== undefined) patch.subreddit = opts.subreddit;
  if (opts.platforms !== undefined) patch.platforms = opts.platforms.split(',').map((s) => s.trim()).filter(Boolean);
  // Empty string is the explicit "clear it" signal for both — null makes the post text-only.
  if (opts.link !== undefined) patch.link_url = opts.link || null;
  if (opts.media !== undefined) patch.media_url = opts.media || null;

  // --platformCaption x="testo", repeatable. No pairs → don't touch the column.
  if (opts.platformCaption?.length) {
    const overrides = parseKeyValuePairs(opts.platformCaption);
    if (!overrides) { fail('--platformCaption expects platform=text (e.g. x="short text")'); process.exit(1); }
    patch.platform_captions = Object.keys(overrides).length ? overrides : null;
  }

  if (Object.keys(patch).length === 0) {
    fail('Specify at least one field to change');
    printHelp();
    process.exit(1);
  }

  await api.updatePost(t, slug, postId, patch);
  ok(`Post updated (${Object.keys(patch).join(', ')}).`);
}

async function regenerate(t: string, slug: string, postId: string, opts: Opts) {
  if (!opts.instruction && !opts.prompt) { fail('--instruction "what to change" or --prompt "full prompt" is required'); process.exit(1); }
  info('Regenerating image…');
  const r = await api.postMedia(t, slug, postId, { action: 'regenerate', instruction: opts.instruction, prompt: opts.prompt });
  if (r.error) { fail(r.error); process.exit(1); }
  if (r.rendered) ok(`Image regenerated: ${r.media_url}`);
  else warn('No image produced — the prompt was saved anyway.');
  if (r.notes) info(r.notes);
}

async function editSlide(t: string, slug: string, postId: string, opts: Opts) {
  const index = Number(opts.index);
  if (!Number.isInteger(index) || index < 0) { fail('--index <n> is required (0 = cover)'); process.exit(1); }
  if (!opts.instruction && !opts.prompt) { fail('--instruction or --prompt is required'); process.exit(1); }
  info(`Regenerating slide ${index}…`);
  const r = await api.postMedia(t, slug, postId, { action: 'slide', index, instruction: opts.instruction, prompt: opts.prompt });
  if (r.error) { fail(r.error); process.exit(1); }
  ok(r.rendered ? `Slide ${index} regenerated.` : `Slide ${index}: prompt updated, no image produced.`);
}

async function reorder(t: string, slug: string, postId: string, opts: Opts) {
  if (!opts.order) { fail('--order "0,2,1" is required (omit an index to delete that slide)'); process.exit(1); }
  const order = opts.order.split(',').map((s) => Number(s.trim()));
  if (order.some((n) => !Number.isInteger(n) || n < 0)) { fail('--order expects comma-separated integer indexes'); process.exit(1); }
  const r = await api.postMedia(t, slug, postId, { action: 'restructure', order });
  if (r.error) { fail(r.error); process.exit(1); }
  ok(`Carousel reordered — ${r.slide_count} slides.`);
}

async function makeVideo(t: string, slug: string, postId: string, opts: Opts) {
  const duration = opts.duration === undefined ? undefined : Number(opts.duration);
  if (duration !== undefined && (!Number.isInteger(duration) || duration < 1 || duration > 15)) {
    fail('--duration expects an integer between 1 and 15 seconds'); process.exit(1);
  }
  info('Rendering the clip — the most expensive call in the engine, may take a few minutes…');
  const r = await api.postMedia(t, slug, postId, {
    action: 'video', duration, script: opts.script,
    instruction: opts.instruction, aspectRatio: opts.aspectRatio
  });
  if (r.error) { fail(r.error); process.exit(1); }
  ok(`${r.duration_seconds}s clip attached: ${r.media_url}`);
  if (r.videos_left !== undefined) info(`Videos left this month: ${r.videos_left}`);
}

async function publishNow(t: string, slug: string, postId: string) {
  info('Publishing…');
  await api.publishPost(t, slug, postId);
  ok('Post published.');
}

async function reschedulePost(t: string, slug: string, postId: string, scheduledFor?: string) {
  if (!scheduledFor) { fail('--scheduledFor is required (format: 2026-06-20T10:00)'); process.exit(1); }
  await api.reschedulePost(t, slug, postId, scheduledFor);
  ok(`Post rescheduled for ${scheduledFor}.`);
}

async function renderImage(t: string, slug: string, postId: string) {
  info('Generating image…');
  const result = await api.renderPost(t, slug, postId);
  if (result.url) ok(`Image generated: ${result.url}`);
  else if (result.error) warn(`Image not generated: ${result.error}`);
  else warn('Image not generated (it may be a text-only post).');
}
