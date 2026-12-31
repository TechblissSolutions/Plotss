import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = process.cwd();
const folder = 'docs/plotss-execution';
const statePath = `${folder}/STATE.json`;
const bay04Active = existsSync(`${folder}/FOUNDER_PHASE_7_REACTIVATION.md`);
const read = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
const sha = (content) => createHash('sha256').update(content).digest('hex');
const git = (...args) => execFileSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', ...args], { encoding: 'utf8' });
function write(path, content) {
  if (existsSync(path) && read(path) === content) return;
  mkdirSync(dirname(path), { recursive: true });
  const temp = join(dirname(path), `.${path.split('/').at(-1)}.${process.pid}.tmp`);
  writeFileSync(temp, content, { flag: 'wx' });
  renameSync(temp, path);
}

const book = read('PLOTSS_PHASE_PROMPTS.md');
const headings = [...book.matchAll(/^## Phase ([0-9]+[A-Z]?) — (.+)$/gm)];
const preamble = book.slice(0, book.indexOf('## Phase index')).trim();
const old = existsSync(statePath) ? JSON.parse(read(statePath)) : { phases: {} };
const architecture = /^(?:src|public|content|e2e|scripts|tests|supabase\/migrations|supabase\/scripts)\//;
const config = /^(?:package(?:-lock)?\.json|next\.config\.ts|tsconfig\.json|vitest\.config\.ts|playwright.*\.config\.ts|eslint\.config\.mjs|postcss\.config\.mjs|supabase\/(?:fresh-migrations\.json|local-config\.toml|local-clerk-config\.toml))$/;
const files = [...new Set(git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0'))].filter((path) =>
  (architecture.test(path) || config.test(path)) && !path.split('/').some((part) => part.startsWith('.')) &&
  existsSync(path) && lstatSync(path).isFile() && !relative(root, realpathSync(path)).startsWith('..'),
).sort();
const runtimeManifest = files.map((path) => `${sha(readFileSync(path))}  ${path}`).join('\n') + '\n';
const runtimeDigest = sha(runtimeManifest);
const commit = git('rev-parse', 'HEAD').trim();
const modified = new Set(git('diff', '--ignore-submodules=all', '--name-only', '-z', 'HEAD', '--', 'src', 'public', 'content', 'e2e', 'scripts', 'tests', 'supabase', '*config*', 'package*.json').split('\0'));
const untracked = new Set(git('ls-files', '--others', '--exclude-standard', '-z').split('\0'));
const fileLines = new Map(runtimeManifest.trimEnd().split('\n').map(line => [line.slice(66), line]));
const digestFor = (inputs) => sha(inputs.map(path => fileLines.get(path) ?? `missing  ${path}`).sort().join('\n'));
const previousStatuses = ['PASS', 'FAIL', 'BLOCKED', 'STALE', 'RUNNING', 'TODO', 'DEFERRED'];
const updates = process.argv[2] ? JSON.parse(read(process.argv[2])) : {};
if (headings.length < 30 || new Set(headings.map(match => match[1])).size !== headings.length) throw new Error('Invalid phase list');
const definitions = headings.map((entry, index) => {
  const [, id, goal] = entry;
  const block = book.slice(entry.index, headings[index + 1]?.index ?? book.length).trim();
  const match = block.match(/^Requires: (NONE|[0-9A-Z, ]+)$/m);
  if (!match) throw new Error(`Missing dependencies for ${id}`);
  return { id, goal, requires: match[1] === 'NONE' ? [] : match[1].split(',').map(x => x.trim()), block };
});
const definitionsById = new Map(definitions.map(phase => [phase.id, phase]));
function validate(id, ancestors = new Set()) {
  if (ancestors.has(id) || !definitionsById.has(id)) throw new Error(`Cyclic or unknown phase ${id}`);
  for (const dependency of definitionsById.get(id).requires) validate(dependency, new Set([...ancestors, id]));
}
definitions.forEach(({ id }) => validate(id));
for (const id of Object.keys(updates)) if (!definitionsById.has(id)) throw new Error(`Unknown record ${id}`);

const phases = Object.fromEntries(definitions.map(({ id, goal, requires, block }) => {
  const content = `${preamble}\n\n${block}\n\nFollow [the master workflow](../../../PLOTSS_MASTER_PROMPT.md) and the current [founder override](../FOUNDER_OVERRIDE.md).\n`;
  const path = `${folder}/prompts/PHASE_${id}.md`;
  const previous = old.phases[id];
  const promptDigest = sha(content);
  if (!existsSync(path) || sha(read(path)) === previous?.promptDigest || sha(read(path)) === promptDigest) write(path, content);
  else write(`${folder}/prompts/PHASE_${id}.proposed.md`, content);
  const update = updates[id];
  if (update && !previousStatuses.includes(update.status)) throw new Error(`Invalid status for ${id}`);
  const design = /^7[A-E]$/.test(id) && !bay04Active;
  const external = ['6B', '6C', '9B', '19B', '21B'].includes(id);
  const stale = previous?.status === 'RUNNING' || (previous?.status === 'PASS' && previous.inputs &&
    (previous.promptDigest !== promptDigest || previous.inputDigest !== digestFor(previous.inputs)));
  const status = design ? 'DEFERRED' : update?.status ?? (stale ? 'STALE' : previous?.status) ?? (external ? 'BLOCKED' : 'TODO');
  const result = { ...previous, goal, requires, status, promptDigest,
    next: design ? 'EXTERNAL DESIGN IN PROGRESS' : update?.next ?? (stale ? 'Reconcile changed inputs and rerun affected gates' : previous?.next) ?? (external ? 'External approval and prerequisite evidence' : 'Read phase prompt and verify its prerequisites'),
    owner: design ? 'Lovable design and Claude/Blender assets' : 'Codex',
  };
  if (update) Object.assign(result, { backend: update.backend ?? previous?.backend, frontend: update.frontend ?? previous?.frontend,
    architecture: update.architecture ?? previous?.architecture, database: update.database ?? previous?.database,
    testing: update.testing ?? previous?.testing, hosted: update.hosted ?? previous?.hosted,
    integration: update.integration ?? previous?.integration, release: update.release ?? 'HOLD', report: update.report ?? previous?.report,
    artifacts: update.artifacts ?? previous?.artifacts ?? [], tests: update.tests ?? previous?.tests ?? [],
    sourceCommit: commit, inputs: update.inputs,
    inputDigest: update.inputDigest ?? (update.inputs ? digestFor(update.inputs) : runtimeDigest), inputScope: update.inputScope ?? (update.inputs ? 'listed runtime paths' : 'runtime-manifest.txt'),
    attempts: (previous?.attempts ?? 0) + 1 });
  return [id, result];
}));

write(`${folder}/runtime-manifest.txt`, runtimeManifest);
write(`${folder}/runtime-changes.txt`, [...fileLines].filter(([path]) => modified.has(path) || untracked.has(path))
  .map(([path, line]) => `${untracked.has(path) ? 'untracked' : 'modified'}  ${line}`).join('\n') + '\n');
write(statePath, JSON.stringify({ commit, runtimeDigest, runtimeInputs: files.length, automaticProgression: true, activeHolds: [
  ...(bay04Active ? ['External design projects'] : ['Phase 7 external design']),
  'Staging and production', 'Hosted providers, payments, notifications, ads and DNS',
], phases }, null, 2) + '\n');
const table = definitions.map(({ id }) => {
  const info = phases[id];
  const report = info.report ? `[Report](${relative(folder, info.report).replaceAll('\\', '/')})` : '—';
  return `| ${id} | ${info.goal} | ${info.requires.join(', ') || 'None'} | ${info.status} | ${report} | ${info.next.replaceAll('|', '\\|')} |`;
}).join('\n');
const designNotice = bay04Active ?
  'Phase 7 is active for guarded local implementation. [Bay 04 founder activation](FOUNDER_PHASE_7_REACTIVATION.md)' :
  'Phase 7 is deferred across all five design tracks. The separate Lovable and Blender work supplies later visual integration.';
write(`${folder}/PLOTSS_MASTER_ROADMAP.md`, `# Plotss execution roadmap\n\n[Founder override](FOUNDER_OVERRIDE.md) · [State](STATE.json) · [Resume](RESUME.md)\n\n${designNotice} Staging, production, external providers and live transactions remain on hold.\n\n| ID | Goal | Requires | Status | Evidence | Next action |\n| --- | --- | --- | --- | --- | --- |\n${table}\n\nArchitecture follows the existing Next.js modular monolith. [Decision and audit](../PLOTSS_GLOBAL_ARCHITECTURE.md)\n`);
console.log(`${definitions.length} prompts and an acyclic dependency graph. ${files.length} runtime inputs recorded.`);
