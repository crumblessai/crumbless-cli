import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { section, c, table, info, ok } from '../lib/display.ts';

export async function cmdPeople(slug: string, opts: {
  action?: string;
  name?: string;
  role?: string;
  description?: string;
  gender?: string;
  ageRange?: string;
  kind?: string;
  consent?: boolean;
  id?: string;
}) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  const action = opts.action ?? 'list';
  switch (action) {
    case 'list':
      return listPeople(session.access_token, slug);
    case 'add':
      return addPerson(session.access_token, slug, opts);
    case 'remove':
      return removePerson(session.access_token, slug, opts.id);
    default:
      console.error(`Unknown action: ${action}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`
${c.bold('People actions:')}

  ${c.green('list')}                    List the brand's people (default)

  ${c.green('add')}                     Add a person
    --name "Andrea"               Name (required)
    --gender female               Gender (female/male) — important for images
    --ageRange "26-35"            Age range
    --role "Founder"              Role
    --description "..."           Description
    --kind ai|real                ai = generate AI photos; real = real person (default real)
    --consent                     Confirm you have the real person's consent (required)

  ${c.green('remove')}                  Remove a person
    --id <personId>               Person ID (from \`people list\`)
`);
}

async function listPeople(token: string, slug: string) {
  const studio = await api.getStudio(token, slug);
  const people = studio.people ?? [];
  section(`People (${people.length})`);
  if (!people.length) {
    info('No people. Add one with `crumbless people ' + slug + ' add --name "..." --gender female`.');
    return;
  }
  table(
    ['ID', 'Name', 'Kind', 'Role', 'Photos'],
    people.map(p => [
      p.id.slice(0, 8),
      p.name,
      p.kind,
      p.role ?? '—',
      p.imageCount > 0 ? String(p.imageCount) : c.red('0'),
    ])
  );
  console.log();
}

async function addPerson(token: string, slug: string, opts: { name?: string; role?: string; description?: string; gender?: string; ageRange?: string; kind?: string; consent?: boolean }) {
  if (!opts.name) { console.error('--name is required'); process.exit(1); }
  const kind = opts.kind === 'ai' ? 'ai' : 'real';
  if (kind === 'ai') console.log(c.yellow('Generating AI person with photos…'));
  const result = await api.addPerson(token, slug, {
    name: opts.name,
    role: opts.role,
    description: opts.description,
    gender: opts.gender,
    ageRange: opts.ageRange,
    kind,
    consent: opts.consent === true,
  });
  ok(`Person "${result.person.name}" added (${result.person.kind}).`);
  if (kind === 'real') info('Real person has no photos. Upload photos in the web app so they appear in generated images.');
}

async function removePerson(token: string, slug: string, id?: string) {
  if (!id) { console.error('--id is required (see `people list`)'); process.exit(1); }
  await api.deletePerson(token, slug, id);
  ok('Person removed.');
}
