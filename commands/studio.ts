import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, c, info, ok, warn } from '../lib/display.ts';

export async function cmdStudio(slug: string, opts: {
  action?: string;
  // Brand kit
  about?: string;
  category?: string;
  audience?: string;
  style?: string;
  language?: string;
  // Colors
  colors?: string;
  // People
  name?: string;
  role?: string;
  description?: string;
  kind?: string;
  gender?: string;
  ageRange?: string;
  vibe?: string;
  consent?: boolean;
  // Documents
  title?: string;
  text?: string;
  // Competitors
  website?: string;
  compKind?: string;
  rationale?: string;
  // Delete
  id?: string;
}) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const action = opts.action ?? 'show';

  switch (action) {
    case 'show':
      return showStudio(session.access_token, slug);
    case 'kit-update':
      return updateKit(session.access_token, slug, opts);
    case 'colors':
      return setColors(session.access_token, slug, opts.colors);
    case 'people-add':
      return addPerson(session.access_token, slug, opts);
    case 'people-generate':
      return generatePerson(session.access_token, slug, opts);
    case 'people-delete':
      return deletePerson(session.access_token, slug, opts.id);
    case 'add-note':
      return addNote(session.access_token, slug, opts);
    case 'delete-doc':
      return deleteDocument(session.access_token, slug, opts.id);
    case 'add-competitor':
      return addCompetitor(session.access_token, slug, opts);
    case 'delete-competitor':
      return deleteCompetitor(session.access_token, slug, opts.id);
    case 'research':
      return researchCompetitors(session.access_token, slug);
    case 'sync-history':
      return syncHistory(session.access_token, slug);
    default:
      console.error(`Unknown action: ${action}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`
${c.bold('Studio actions:')}

  ${c.green('show')}                    Show the full Studio (default)

  ${c.green('kit-update')}              Update brand kit data
    --about "..."               Brand description
    --category "..."            Category
    --audience "..."            Target audience
    --style "..."               Visual style
    --language "en"             Post language

  ${c.green('colors')}                 Set brand colors
    --colors "#ff0000,#00ff00"  Comma-separated hex list

  ${c.green('people-add')}             Add a real person
    --name "Name"               Name (required)
    --role "Role"              Role
    --description "..."         Description

  ${c.green('people-generate')}        Generate an AI person
    --name "Name"               Name (required)
    --role "Role"              Role
    --gender female|male        Gender
    --ageRange 26-35            Age range
    --vibe professional|casual  Style

  ${c.green('people-delete')}          Delete a person
    --id <uuid>                 Person ID

  ${c.green('add-note')}               Add a note/knowledge
    --title "Title"            Title (default: "Note")
    --text "Content..."        Text (required)

  ${c.green('delete-doc')}             Delete a document
    --id <uuid>                 Document ID

  ${c.green('add-competitor')}         Add a competitor
    --name "Name"               Name (required)
    --website "example.com"     Website
    --compKind direct|indirect  Kind
    --rationale "..."           Rationale

  ${c.green('delete-competitor')}      Delete a competitor
    --id <uuid>                 Competitor ID

  ${c.green('research')}               Research competitors with AI

  ${c.green('sync-history')}           Sync post history from social accounts
`);
}

async function showStudio(token: string, slug: string) {
  const data = await api.getStudio(token, slug);

  section('Studio');

  // Completeness
  const barLen = 25;
  const filled = Math.round((data.studioPct / 100) * barLen);
  const scoreColor = data.studioPct >= 80 ? c.green : data.studioPct >= 50 ? c.yellow : c.red;
  const bar = scoreColor('█'.repeat(filled)) + c.dim('░'.repeat(barLen - filled));
  console.log(`  Completeness: [${bar}] ${c.bold(`${data.studioPct}%`)}`);
  console.log();

  // Brand kit
  section('Brand Kit');
  const kit = data.kit as Record<string, unknown> | null;
  if (kit) {
    if (kit.category) console.log(`  Category:     ${kit.category}`);
    if (kit.about) console.log(`  About:         ${c.dim(String(kit.about).slice(0, 100))}${String(kit.about).length > 100 ? '…' : ''}`);
    if (kit.target_audience) console.log(`  Audience:      ${c.dim(String(kit.target_audience).slice(0, 100))}`);
    if (kit.brand_style) console.log(`  Style:        ${kit.brand_style}`);
    if (kit.visual_style) console.log(`  Visual style: ${kit.visual_style}`);
  }
  if (data.language) console.log(`  Language:     ${data.language}`);

  // Colors
  const colors = (kit?.brand_colors as string[]) ?? [];
  if (colors.length) {
    console.log(`  Colors:       ${colors.map(col => c.hex(col)(col)).join(' ')}`);
  }

  console.log();

  // Products
  section(`Products (${data.products.length})`);
  for (const p of data.products) {
    console.log(`  ${c.bold(p.title)}${p.pricing ? ` · ${p.pricing}` : ''}`);
  }
  console.log();

  // People
  section(`People (${data.people.length})`);
  for (const p of data.people) {
    const badge = p.kind === 'ai' ? c.cyan('🤖') : '👤';
    console.log(`  ${badge} ${c.bold(p.name)} — ${p.role ?? '—'}  ${c.dim(p.id.slice(0, 8))}`);
  }
  console.log();

  // Competitors
  section(`Competitors (${data.competitors.length})`);
  for (const comp of data.competitors) {
    const src = comp.source === 'ai' ? c.cyan('🤖') : '👤';
    console.log(`  ${src} ${c.bold(comp.name)} — ${comp.website ?? '—'} (${comp.kind})  ${c.dim(comp.id.slice(0, 8))}`);
  }
  console.log();

  // Knowledge
  section(`Knowledge (${data.documents.length})`);
  for (const doc of data.documents) {
    const icon = doc.kind === 'image' ? '🖼' : doc.kind === 'document' ? '📄' : '📝';
    console.log(`  ${icon} ${doc.title}  ${c.dim(doc.id.slice(0, 8))}`);
  }
  console.log();

  // Platform instructions
  const instrEntries = Object.entries(data.platformInstructions).filter(([, v]) => v);
  if (instrEntries.length) {
    section('Per-platform instructions');
    for (const [plat, instr] of instrEntries) {
      console.log(`  ${c.bold(plat)}: ${c.dim(instr.slice(0, 80))}${instr.length > 80 ? '…' : ''}`);
    }
    console.log();
  }
}

async function updateKit(token: string, slug: string, opts: { about?: string; category?: string; audience?: string; style?: string; language?: string }) {
  await api.updateBrandKit(token, slug, {
    about: opts.about,
    category: opts.category,
    target_audience: opts.audience,
    brand_style: opts.style,
    language: opts.language,
  });
  ok('Brand kit updated.');
}

async function setColors(token: string, slug: string, colorsStr?: string) {
  if (!colorsStr) {
    console.error('Provide colors with --colors "#hex1,#hex2,..."');
    process.exit(1);
  }
  const colors = colorsStr.split(',').map(s => s.trim()).filter(Boolean);
  const result = await api.updateColors(token, slug, colors);
  ok(`Colors updated: ${result.colors.join(', ')}`);
}

async function addPerson(token: string, slug: string, opts: { name?: string; role?: string; description?: string; consent?: boolean }) {
  if (!opts.name) { console.error('--name is required'); process.exit(1); }
  const result = await api.addPerson(token, slug, {
    name: opts.name,
    role: opts.role,
    description: opts.description,
    kind: 'real',
    consent: opts.consent === true,
  });
  ok(`Person added: ${result.person.name} (${result.person.id})`);
}

async function generatePerson(token: string, slug: string, opts: { name?: string; role?: string; gender?: string; ageRange?: string; vibe?: string; description?: string }) {
  if (!opts.name) { console.error('--name is required'); process.exit(1); }
  console.log(c.yellow('Generating AI person (may take a few seconds)…'));
  const result = await api.addPerson(token, slug, {
    name: opts.name,
    role: opts.role,
    kind: 'ai',
    gender: opts.gender,
    ageRange: opts.ageRange,
    vibe: opts.vibe,
    description: opts.description,
  });
  ok(`AI person generated: ${result.person.name} (${result.person.id})`);
}

async function deletePerson(token: string, slug: string, id?: string) {
  if (!id) { console.error('--id is required'); process.exit(1); }
  await api.deletePerson(token, slug, id);
  ok('Person deleted.');
}

async function addNote(token: string, slug: string, opts: { title?: string; text?: string }) {
  if (!opts.text) { console.error('--text is required'); process.exit(1); }
  const result = await api.addDocument(token, slug, {
    title: opts.title ?? 'Note',
    content_text: opts.text,
    kind: 'note',
  });
  ok(`Note added: ${result.document.title} (${result.document.id})`);
}

async function deleteDocument(token: string, slug: string, id?: string) {
  if (!id) { console.error('--id is required'); process.exit(1); }
  await api.deleteDocument(token, slug, id);
  ok('Document deleted.');
}

async function addCompetitor(token: string, slug: string, opts: { name?: string; website?: string; compKind?: string; rationale?: string }) {
  if (!opts.name) { console.error('--name is required'); process.exit(1); }
  const result = await api.addCompetitor(token, slug, {
    name: opts.name,
    website: opts.website,
    kind: opts.compKind ?? 'direct',
    rationale: opts.rationale,
  });
  ok(`Competitor added: ${result.competitor.name} (${result.competitor.id})`);
}

async function deleteCompetitor(token: string, slug: string, id?: string) {
  if (!id) { console.error('--id is required'); process.exit(1); }
  await api.deleteCompetitor(token, slug, id);
  ok('Competitor deleted.');
}

async function researchCompetitors(token: string, slug: string) {
  console.log(c.yellow('Researching competitors with AI…'));
  const result = await api.researchCompetitors(token, slug);
  ok(`Found ${result.found} competitors, ${result.added} new added.`);
}

async function syncHistory(token: string, slug: string) {
  console.log(c.yellow('Syncing post history…'));
  const result = await api.syncHistory(token, slug);
  if (result.noAccounts) {
    warn('No social accounts connected.');
  } else {
    ok(`${result.synced} posts synced.`);
    if (result.errors?.length) {
      warn(`${result.errors.length} errors: ${result.errors.slice(0, 3).join(', ')}`);
    }
  }
}
