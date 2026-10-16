import { loadSession } from '../lib/auth.ts';
import { api } from '../lib/api.ts';
import { c } from '../lib/display.ts';

export async function cmdAi(slug: string, opts: { message?: string; pipe?: boolean }) {
  const session = await loadSession();
  if (!session) { console.error('Session expired or not found. Run: crumbless login'); process.exit(1); }

  let message = opts.message;

  // Read from stdin if piped
  if (!message && !process.stdin.isTTY) {
    const chunks: Uint8Array[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk));
    }
    const total = chunks.reduce((n, c) => n + c.byteLength, 0);
    const buf = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      buf.set(c, offset);
      offset += c.byteLength;
    }
    message = new TextDecoder().decode(buf).trim();
  }

  if (!message) {
    console.error('Provide a message with --message "..." or pipe it via stdin');
    console.error('');
    console.error('Examples:');
    console.error(`  crumbless ai ${slug} --message "Analyze my latest posts"`);
    console.error(`  echo "Change the tone to friendly" | crumbless ai ${slug}`);
    console.error(`  crumbless ai ${slug} --message "Add Notion as a competitor"`);
    process.exit(1);
  }

  try {
    const response = await api.chat(session.access_token, slug, message);
    // In pipe mode, output raw text (for AI agents)
    if (opts.pipe || !process.stdout.isTTY) {
      process.stdout.write(response);
    } else {
      console.log(response);
    }
  } catch (e) {
    console.error(`Error: ${String(e)}`);
    process.exit(1);
  }
}
