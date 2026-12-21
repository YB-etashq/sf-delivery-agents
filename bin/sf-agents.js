#!/usr/bin/env node
/*
 * sf-agents: add the Salesforce AI delivery agents to an SFDX project.
 *
 *   sf-agents init     install agents + set up project-config.yaml (asks a few questions)
 *   sf-agents update   refresh agent files to this kit's version (keeps your config and learnings)
 *   sf-agents status   show what is installed and what is missing
 *   sf-agents skills [add <url> | sync [name]]   manage skills that live in git repos
 *
 * Options: --yes (accept defaults, no questions), --force (run outside an SFDX project),
 *          --name, --code, --client, --build-org <alias>, --test-org <alias>,
 *          --deploy-method <git_cicd|devops_center|sfdx_no_git|change_sets|hybrid>,
 *          --standards (update: also replace org-standards.md)
 * No dependencies: Node 18+ only.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');

const KIT_DIR = path.resolve(__dirname, '..');
const TEMPLATE = path.join(KIT_DIR, 'template');
const KIT_VERSION = require(path.join(KIT_DIR, 'package.json')).version;
const CWD = process.cwd();
const MARK_START = '<!-- sf-agents:start (managed by sf-agents; edit outside this block) -->';
const MARK_END = '<!-- sf-agents:end -->';
const DEPLOY_METHODS = ['sfdx_no_git', 'git_cicd', 'change_sets', 'devops_center', 'hybrid'];

// Files the kit owns: replaced on init and update.
const MANAGED = [
  '.claude/agents/sf-planner.md',
  '.claude/agents/sf-developer.md',
  '.claude/agents/sf-tester.md',
  '.claude/agents/sf-browser.md',
  '.claude/commands/plan.md',
  '.claude/commands/build.md',
  '.claude/commands/fix.md',
  '.claude/commands/test.md',
  '.claude/commands/test-and-fix.md',
  '.claude/commands/handoff.md',
  'planner-config/plan-template.md',
  'planner-config/handoff-template.md',
  'planner-config/AGENTS-GUIDE.md',
];
// Files the project owns after init: created once, never overwritten.
const PROJECT_OWNED = [
  'planner-config/project-config.yaml',
  'planner-config/org-learnings.md',
  'requirements/_example/sample-requirement.md',
  '.claude/skills/README.md',
];
// Company file: created on init; replaced on update only with --standards.
const STANDARDS = 'planner-config/org-standards.md';
const IGNORE_LINES = ['.sf-planner-tmp/', '.sf-tester-tmp/'];

// ---------------------------------------------------------------- helpers
const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith('--') ? args[0] : 'help';
function opt(name) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
}
const flag = (name) => args.includes('--' + name);
const log = (m = '') => console.log(m);
const ok = (m) => console.log('  ✓ ' + m);
const skip = (m) => console.log('  - ' + m);
const warn = (m) => console.log('  ! ' + m);

function copyFile(rel) {
  const src = path.join(TEMPLATE, rel);
  const dst = path.join(CWD, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
const exists = (rel) => fs.existsSync(path.join(CWD, rel));
const read = (rel) => fs.readFileSync(path.join(CWD, rel), 'utf8');
const write = (rel, txt) => {
  fs.mkdirSync(path.dirname(path.join(CWD, rel)), { recursive: true });
  fs.writeFileSync(path.join(CWD, rel), txt);
};

// Line queue: works for typed answers and for piped input (readline.question drops piped lines).
let rl;
const lines = [];
const waiters = [];
let inputClosed = false;
function nextLine() {
  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, terminal: false });
    rl.on('line', (l) => (waiters.length ? waiters.shift()(l) : lines.push(l)));
    rl.on('close', () => { inputClosed = true; while (waiters.length) waiters.shift()(null); });
  }
  if (lines.length) return Promise.resolve(lines.shift());
  if (inputClosed) return Promise.resolve(null);
  return new Promise((res) => waiters.push(res));
}
async function ask(question, def) {
  if (flag('yes')) return def;
  const suffix = def !== undefined && def !== '' ? ` [${def}]` : '';
  process.stdout.write(`  ? ${question}${suffix}: `);
  const answer = await nextLine();
  if (answer === null) { process.stdout.write('\n'); return def; }
  if (!process.stdin.isTTY) process.stdout.write(answer + '\n');
  return answer.trim() === '' ? def : answer.trim();
}
async function choose(question, choices, def) {
  log(`  ? ${question}`);
  choices.forEach((c, i) => log(`      ${i + 1}) ${c.label}`));
  const defIdx = Math.max(0, choices.findIndex((c) => c.value === def)) + 1;
  for (;;) {
    const a = await ask('Choose a number', String(defIdx));
    const n = parseInt(a, 10);
    if (n >= 1 && n <= choices.length) return choices[n - 1].value;
    const byValue = choices.find((c) => c.value === a);
    if (byValue) return byValue.value;
    warn('Please enter one of the numbers shown.');
  }
}

// ---------------------------------------------------------------- org detection
function listOrgs() {
  try {
    const out = execSync('sf org list --json', { stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 }).toString();
    const r = JSON.parse(out).result || {};
    const all = [];
    for (const o of [].concat(r.nonScratchOrgs || [], r.sandboxes || [], r.other || [], r.devHubs || [])) {
      if (!all.find((x) => x.username === o.username)) {
        const url = (o.instanceUrl || '').toLowerCase();
        all.push({ alias: o.alias || o.username, username: o.username, type: url.includes('.sandbox.') || o.isSandbox ? 'sandbox' : 'production', status: o.connectedStatus || '' });
      }
    }
    for (const o of r.scratchOrgs || []) {
      if (!all.find((x) => x.username === o.username)) all.push({ alias: o.alias || o.username, username: o.username, type: 'scratch', status: o.status || '' });
    }
    return all;
  } catch (e) {
    return null; // sf CLI missing or failed
  }
}

// ---------------------------------------------------------------- settings / CLAUDE.md / ignores
function mergeSettings() {
  const tpl = JSON.parse(fs.readFileSync(path.join(TEMPLATE, '.claude/settings.json'), 'utf8'));
  const rel = '.claude/settings.json';
  if (!exists(rel)) { copyFile(rel); ok('.claude/settings.json created (agent safety rules)'); return; }
  let cur;
  try { cur = JSON.parse(read(rel)); } catch (e) { warn('.claude/settings.json is not valid JSON; left unchanged. Merge the rules from the kit by hand.'); return; }
  cur.permissions = cur.permissions || {};
  let added = 0;
  for (const key of ['allow', 'ask', 'deny']) {
    const list = cur.permissions[key] || [];
    for (const rule of tpl.permissions[key] || []) {
      // A deny in the kit wins: remove the same rule from the user's allow/ask.
      if (!list.includes(rule)) { list.push(rule); added++; }
    }
    cur.permissions[key] = list;
  }
  for (const rule of tpl.permissions.deny || []) {
    for (const key of ['allow', 'ask']) cur.permissions[key] = cur.permissions[key].filter((r) => r !== rule);
  }
  write(rel, JSON.stringify(cur, null, 2) + '\n');
  ok(`.claude/settings.json merged (${added} rule(s) added; your existing rules kept)`);
}

function mergeClaudeMd() {
  const block = `${MARK_START}\n${fs.readFileSync(path.join(TEMPLATE, 'CLAUDE.agents.md'), 'utf8').trim()}\n${MARK_END}\n`;
  if (!exists('CLAUDE.md')) { write('CLAUDE.md', block); ok('CLAUDE.md created'); return; }
  const cur = read('CLAUDE.md');
  const s = cur.indexOf(MARK_START), e = cur.indexOf(MARK_END);
  if (s >= 0 && e > s) {
    write('CLAUDE.md', cur.slice(0, s) + block + cur.slice(e + MARK_END.length).replace(/^\n/, ''));
    ok('CLAUDE.md agent section updated (rest of the file kept)');
  } else {
    write('CLAUDE.md', cur.replace(/\s*$/, '\n\n') + block);
    ok('CLAUDE.md: agent section appended (your content kept)');
  }
}

function addIgnoreLines(file) {
  if (!exists(file) && file === '.forceignore' && !exists('sfdx-project.json')) return;
  const cur = exists(file) ? read(file) : '';
  const missing = IGNORE_LINES.filter((l) => !cur.split(/\r?\n/).includes(l));
  if (!missing.length) return;
  write(file, cur.replace(/\s*$/, cur ? '\n\n' : '') + '# sf-agents scratch folders\n' + missing.join('\n') + '\n');
  ok(`${file}: added ${missing.join(', ')}`);
}

// ---------------------------------------------------------------- project config
function apiVersion() {
  try { return JSON.parse(read('sfdx-project.json')).sourceApiVersion || '62.0'; } catch (e) { return '62.0'; }
}

function buildConfig(a) {
  let t = fs.readFileSync(path.join(TEMPLATE, 'planner-config/project-config.yaml'), 'utf8');
  const q = (v) => JSON.stringify(v || '');
  const once = (re, rep) => { if (!re.test(t)) throw new Error('config template changed: ' + re); t = t.replace(re, rep); };
  once(/^(  name: )"<CHANGE_ME>"/m, `$1${q(a.name)}`);
  once(/^(  code: )"<CHANGE_ME>"/m, `$1${q(a.code)}`);
  once(/^(  client: )"<CHANGE_ME>"/m, `$1${q(a.client)}`);
  once(/^(  description: )"<CHANGE_ME>"/m, `$1${q(a.description || a.name)}`);
  const orgs = ['orgs:'];
  for (const o of a.orgs) {
    orgs.push(`  - name: ${q(o.name)}`, `    alias: ${q(o.alias)}`, `    type: ${q(o.type)}`,
      `    purpose: ${q(o.purpose)}`, `    agent_access: ${q(o.access)}`);
  }
  once(/^orgs:\n[\s\S]*?\n(?=\n# -+ 3\.)/m, orgs.join('\n') + '\n');
  once(/^(  api_version: )"[^"]*"/m, `$1${q(a.api)}`);
  once(/^(  build_org: )"[^"]*"/m, `$1${q(a.buildOrg)}`);
  once(/^(  test_org: )"[^"]*"/m, `$1${q(a.testOrg)}`);
  once(/^(  deployment_method: )"<CHANGE_ME>"/m, `$1${q(a.deployMethod)}`);
  once(/^(  requirements_dir: )"requirements\/<CHANGE_ME>"/m, `$1${q('requirements/' + a.code)}`);
  return t;
}

async function askOrg(role, orgs, def) {
  if (orgs && orgs.length) {
    const choices = orgs.filter((o) => o.type !== 'production').map((o) => ({ label: `${o.alias}  (${o.type}${o.status ? ', ' + o.status : ''})`, value: o.alias }));
    choices.push({ label: 'None / not connected yet', value: '' });
    return choose(`Which connected org is the ${role}?`, choices, def || (choices[0] && choices[0].value));
  }
  return ask(`SF CLI alias of the ${role} (leave empty if not connected yet)`, def || '');
}

async function setupConfig() {
  const rel = 'planner-config/project-config.yaml';
  if (exists(rel)) { skip(`${rel} already exists, kept as is`); return null; }
  log('\nProject setup (press Enter to accept the value in [brackets]):');
  const folder = path.basename(CWD);
  const name = opt('name') || await ask('Project name', folder);
  const defCode = (opt('code') || name).toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 10) || 'PROJ';
  const code = (opt('code') || await ask('Project code (short, no spaces; used for folder names)', defCode)).toUpperCase().replace(/[^A-Z0-9-]+/g, '');
  const client = opt('client') || await ask('Client / business unit', 'Internal');
  const description = flag('yes') ? name : await ask('One-line description', name);

  const orgs = listOrgs();
  if (orgs === null) warn('Salesforce CLI not found or not logged in; enter aliases by hand (you can change them later).');
  else if (!orgs.length) warn('No connected orgs found. Log in later with: sf org login web --alias <alias>');
  const firstSandbox = orgs && (orgs.find((o) => o.type !== 'production') || {}).alias;
  const buildAlias = opt('build-org') !== undefined ? opt('build-org') : await askOrg('BUILD org (developer agent deploys here)', orgs, firstSandbox);
  const sameTest = opt('test-org') !== undefined ? false : (await ask('Is the TEST org the same as the build org? (y/n)', 'y')).toLowerCase().startsWith('y');
  const testAlias = opt('test-org') !== undefined ? opt('test-org') : sameTest ? buildAlias : await askOrg('TEST org (tester agent runs test cases here)', orgs, '');
  const deployMethod = opt('deploy-method') || await choose('How do you deploy to higher orgs on this project?', [
    { label: 'SF CLI with package.xml, no Git (sfdx_no_git)', value: 'sfdx_no_git' },
    { label: 'Git + CI/CD pipeline (git_cicd)', value: 'git_cicd' },
    { label: 'Change sets (change_sets)', value: 'change_sets' },
    { label: 'Salesforce DevOps Center (devops_center)', value: 'devops_center' },
    { label: 'Mix of methods (hybrid)', value: 'hybrid' },
  ], 'sfdx_no_git');
  if (!DEPLOY_METHODS.includes(deployMethod)) throw new Error('Unknown --deploy-method ' + deployMethod);

  const typeOf = (alias) => ((orgs || []).find((o) => o.alias === alias) || {}).type || 'sandbox';
  const list = [{ name: 'BUILD', alias: buildAlias, type: typeOf(buildAlias), purpose: 'build', access: 'deploy' }];
  if (testAlias && testAlias !== buildAlias) list.push({ name: 'TEST', alias: testAlias, type: typeOf(testAlias), purpose: 'test', access: 'deploy' });
  list.push({ name: 'PROD', alias: '', type: 'production', purpose: 'production', access: 'none' });
  for (const o of list) {
    if (o.access === 'deploy' && o.type === 'production') {
      warn(`${o.alias} looks like a PRODUCTION org. Agents must not deploy there; set to read-only. Use a sandbox or scratch org instead.`);
      o.access = 'read';
    }
  }
  const testName = testAlias && testAlias !== buildAlias ? 'TEST' : 'BUILD';
  write(rel, buildConfig({ name, code, client, description, orgs: list, api: apiVersion(), buildOrg: 'BUILD', testOrg: testName, deployMethod }));
  fs.mkdirSync(path.join(CWD, 'requirements', code), { recursive: true });
  ok(`${rel} created for ${code} (build org: ${buildAlias || 'not set'}, test org: ${testAlias || 'not set'})`);
  ok(`requirements/${code}/ created: put requirement files here`);
  return { code, buildAlias };
}

// ---------------------------------------------------------------- commands
function preflight() {
  if (!exists('sfdx-project.json') && !flag('force')) {
    log('\nThis folder has no sfdx-project.json, so it does not look like a Salesforce project:');
    log('  ' + CWD);
    log('Open the SFDX project folder in VS Code and run this again, or add --force.');
    process.exit(1);
  }
}

function installManaged(onlyMissing) {
  let n = 0;
  for (const rel of MANAGED) {
    if (onlyMissing && exists(rel)) continue;
    copyFile(rel); n++;
  }
  ok(`${n} agent file(s) installed in .claude/ and planner-config/`);
}

async function init() {
  preflight();
  log(`\nAdding Salesforce delivery agents v${KIT_VERSION} to ${CWD}\n`);
  installManaged(false);
  for (const rel of PROJECT_OWNED.filter((r) => !r.endsWith('project-config.yaml'))) {
    if (exists(rel)) skip(`${rel} already exists, kept`); else { copyFile(rel); ok(`${rel} created`); }
  }
  if (exists(STANDARDS)) skip(`${STANDARDS} already exists, kept`); else { copyFile(STANDARDS); ok(`${STANDARDS} created (edit once with your company rules)`); }
  mergeSettings();
  mergeClaudeMd();
  for (const d of ['plans', 'manifest']) fs.mkdirSync(path.join(CWD, d), { recursive: true });
  addIgnoreLines('.gitignore');
  addIgnoreLines('.forceignore');
  write('.claude/sf-agents-version', KIT_VERSION + '\n');
  const cfg = await setupConfig();
  if (rl) rl.close();
  const code = cfg ? cfg.code : '<CODE>';
  log('\nDone. Next steps:');
  if (cfg && !cfg.buildAlias) log('  1. Connect your sandbox:  sf org login web --alias <alias> --instance-url https://test.salesforce.com\n     then set its alias in planner-config/project-config.yaml');
  log(`  - Check planner-config/project-config.yaml (packages, trigger pattern, integrations)`);
  log(`  - Put a requirement in requirements/${code}/ and, in a NEW Claude Code conversation, run:`);
  log(`      /plan requirements/${code}/<file>.md`);
  log('  - Guide: planner-config/AGENTS-GUIDE.md\n');
}

function update() {
  preflight();
  const prev = exists('.claude/sf-agents-version') ? read('.claude/sf-agents-version').trim() : 'unknown';
  log(`\nUpdating Salesforce delivery agents ${prev} -> v${KIT_VERSION} in ${CWD}\n`);
  installManaged(false);
  for (const rel of PROJECT_OWNED) {
    if (exists(rel)) skip(`${rel} kept (yours)`); else { copyFile(rel); ok(`${rel} created (was missing)`); }
  }
  if (flag('standards')) { copyFile(STANDARDS); ok(`${STANDARDS} replaced with the kit version`); }
  else if (!exists(STANDARDS)) { copyFile(STANDARDS); ok(`${STANDARDS} created`); }
  else skip(`${STANDARDS} kept (use --standards to replace it with the kit version)`);
  mergeSettings();
  mergeClaudeMd();
  addIgnoreLines('.gitignore');
  addIgnoreLines('.forceignore');
  write('.claude/sf-agents-version', KIT_VERSION + '\n');
  if (exists(SKILLS_DIR)) { const n = writeSkillsIndex(); ok(`${SKILLS_DIR}/SKILLS-INDEX.md refreshed (${n} skills)`); }
  if (exists('planner-config/project-config.yaml')) {
    const cfg = read('planner-config/project-config.yaml');
    const tplKeys = [...fs.readFileSync(path.join(TEMPLATE, 'planner-config/project-config.yaml'), 'utf8').matchAll(/^(\w+):\s*(#.*)?$/gm)].map((m) => m[1]);
    const missing = tplKeys.filter((k) => !new RegExp('^' + k + ':', 'm').test(cfg));
    if (missing.length) warn(`project-config.yaml is missing section(s) added in newer versions: ${missing.join(', ')}. Copy them from the kit's template/planner-config/project-config.yaml.`);
  }
  log('\nDone. Start a NEW Claude Code conversation so the updated agents load.\n');
}

function status() {
  const ver = exists('.claude/sf-agents-version') ? read('.claude/sf-agents-version').trim() : null;
  log(`\nKit version: v${KIT_VERSION}   Installed here: ${ver ? 'v' + ver : 'not installed'}`);
  for (const rel of [...MANAGED, ...PROJECT_OWNED, STANDARDS, '.claude/settings.json', 'CLAUDE.md']) {
    log(`  ${exists(rel) ? '✓' : '✗'} ${rel}`);
  }
  if (exists('planner-config/project-config.yaml') && read('planner-config/project-config.yaml').split(/\r?\n/).some((l) => !l.trim().startsWith('#') && l.includes('<CHANGE_ME>'))) warn('project-config.yaml still has <CHANGE_ME> values');
  if (ver && ver !== KIT_VERSION) log(`\nRun "sf-agents update" to move from v${ver} to v${KIT_VERSION}.`);
  if (exists(SKILLS_DIR)) skillsList(); else log('');
}

// ---------------------------------------------------------------- skills from git
// A pointer skill is .claude/skills/<name>/SKILL.md whose frontmatter has `source:` (a git URL).
// `sf-agents skills sync` clones the pinned ref and installs each skill folder from the repo
// as .claude/skills/<prefix>-<skill>/ so Claude Code and the agents load them like any skill.
const SKILLS_DIR = '.claude/skills';
const SOURCE_MARK = '.sf-skill-source.json';
const LOCK = '.claude/skills/skills-lock.json';
const SCRIPT_EXT = /\.(sh|bash|ps1|bat|cmd|py|js|mjs|cjs|ts|rb|pl)$/i;

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  if (!m) return out;
  const lines = m[1].split(/\r?\n/);
  const unq = (x) => x.trim().replace(/^["']|["']$/g, '');
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([A-Za-z0-9_-]+):\s*(.*?)\s*$/);
    if (!kv) continue;
    let v = kv[2];
    const qm = v.match(/^(["'])(.*?)\1(\s+#.*)?$/);
    if (qm) { out[kv[1]] = qm[2]; continue; }
    v = v.replace(/(^|\s+)#.*$/, '');
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map(unq).filter(Boolean);
    else if (v === '' || /^[>|][-+]?$/.test(v)) {
      // block list (  - item) or folded/literal text on the following indented lines
      const block = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) block.push(lines[++i]);
      if (block.length && block.every((l) => /^\s+-\s/.test(l))) v = block.map((l) => unq(l.replace(/^\s+-\s/, '').replace(/\s+#.*$/, '')));
      else v = block.map((l) => l.trim()).join(' ');
    } else v = unq(v);
    out[kv[1]] = v;
  }
  return out;
}

function findPointers() {
  const dir = path.join(CWD, SKILLS_DIR);
  if (!fs.existsSync(dir)) return [];
  const res = [];
  for (const name of fs.readdirSync(dir)) {
    const f = path.join(dir, name, 'SKILL.md');
    if (!fs.existsSync(f) || fs.existsSync(path.join(dir, name, SOURCE_MARK))) continue;
    const fm = frontmatter(fs.readFileSync(f, 'utf8'));
    if (fm.source) res.push({ name, ...fm });
  }
  return res;
}

function git(argsList, cwd) {
  return require('child_process').execFileSync('git', argsList, { cwd, stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 }).toString().trim();
}

function skillFoldersIn(root) {
  const found = [];
  (function walk(d, depth) {
    if (depth > 4) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (fs.existsSync(path.join(p, 'SKILL.md'))) found.push(p);
      else walk(p, depth + 1);
    }
  })(root, 0);
  if (fs.existsSync(path.join(root, 'SKILL.md'))) found.unshift(root);
  return found;
}

function listFiles(d) {
  const out = [];
  (function walk(x) {
    for (const e of fs.readdirSync(x, { withFileTypes: true })) {
      const p = path.join(x, e.name);
      if (e.isDirectory()) walk(p); else out.push(p);
    }
  })(d);
  return out;
}


const BROAD_RE = /(^|[\s,])Bash([\s,]|$)|Bash\(sf\)|Bash\(bash\)|Bash\(node\)|deploy|data (create|update|delete|upsert|import)/i;
function toList(v) { return Array.isArray(v) ? v : v ? [v] : []; }
function wildcard(pattern) { return new RegExp('^' + String(pattern).trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); }
function matchesAny(name, patterns) { return patterns.some((p) => wildcard(p).test(name)); }
function allowedTools(fm) { const at = fm['allowed-tools']; return at ? (Array.isArray(at) ? at.join(' ') : String(at)) : ''; }
const isTrue = (v) => v === true || /^(true|yes|1)$/i.test(String(v || ''));

// One compact file the agents read to find skills, even when Claude Code's own listing drops descriptions.
function writeSkillsIndex() {
  const dir = path.join(CWD, SKILLS_DIR);
  if (!fs.existsSync(dir)) return;
  const groups = {};
  let count = 0;
  for (const d of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, d, 'SKILL.md');
    if (!fs.existsSync(f)) continue;
    const fm = frontmatter(fs.readFileSync(f, 'utf8'));
    if (fm.source) continue; // pointer, not a skill
    if (isTrue(fm['disable-model-invocation'])) continue;
    const fromGit = fs.existsSync(path.join(dir, d, SOURCE_MARK));
    const desc = String(fm.description || '(no description)').replace(/\s+/g, ' ').replace(/^(Use when|Use this skill when)\s*/i, '');
    const short = desc.length > 110 ? desc.slice(0, 107).replace(/\s+\S*$/, '') + '…' : desc;
    const g = fromGit ? d.split('-')[0] : 'team';
    (groups[g] = groups[g] || []).push(`- \`${d}\`: ${short}`);
    count++;
  }
  const order = Object.keys(groups).sort((a, b) => (a === 'team' ? -1 : b === 'team' ? 1 : a.localeCompare(b)));
  const out = ['# Skills index', '',
    `Generated by \`sf-agents\` (${new Date().toISOString().slice(0, 10)}). ${count} skills. Not a skill itself.`,
    'Agents: scan this list to find candidate skills, then load the full skill (Skill tool or its SKILL.md) before using it.',
    'Team skills added since the last sync may be missing here; Glob `.claude/skills/*/SKILL.md` for them.', ''];
  for (const g of order) { out.push(`## ${g === 'team' ? 'Team skills' : g}`, ...groups[g], ''); }
  fs.writeFileSync(path.join(dir, 'SKILLS-INDEX.md'), out.join('\n'));
  return count;
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');

function syncPointer(p, lock) {
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-skill-'));
  const ref = p.ref || '';
  const isSha = /^[0-9a-f]{7,40}$/i.test(ref);
  log(`\n  ${p.name}: ${p.source}${ref ? ' @ ' + ref : ''}`);
  if (!ref) warn('no `ref:` set, so the default branch is used. Pin a tag or commit for repeatable builds.');
  try {
    if (ref && !isSha) git(['clone', '--quiet', '--depth', '1', '--branch', ref, p.source, tmp]);
    else {
      git(['clone', '--quiet', p.source, tmp]);
      if (isSha) git(['checkout', '--quiet', ref], tmp);
    }
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw new Error(`could not clone ${p.source}${ref ? ' at ' + ref : ''}: ${(e.stderr || e.message).toString().split('\n')[0]}`);
  }
  const commit = git(['rev-parse', 'HEAD'], tmp);
  const base = path.join(tmp, p.path || '');
  if (!fs.existsSync(base)) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error(`path "${p.path}" not found in ${p.source}`); }
  let folders = skillFoldersIn(base);
  const include = toList(p.include).filter((x) => x !== '');
  const exclude = toList(p.exclude).filter((x) => x !== '');
  if (include.length && !include.includes('*')) {
    const missing = include.filter((x) => !x.includes('*') && !folders.some((f) => path.basename(f) === x));
    if (missing.length) warn(`not in the repo (check spelling): ${missing.join(', ')}`);
    folders = folders.filter((f) => matchesAny(path.basename(f), include));
  }
  if (exclude.length) folders = folders.filter((f) => !matchesAny(path.basename(f), exclude));
  const skipBroad = isTrue(p['skip-broad']);
  const skippedBroad = [];
  if (skipBroad) {
    folders = folders.filter((f) => {
      const b = BROAD_RE.test(allowedTools(frontmatter(fs.readFileSync(path.join(f, 'SKILL.md'), 'utf8'))));
      if (b) skippedBroad.push(path.basename(f));
      return !b;
    });
  }
  if (!folders.length) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error(`no SKILL.md folders found in ${p.source}${p.path ? '/' + p.path : ''}`); }

  const prefix = p.prefix === undefined ? p.name : p.prefix === 'none' ? '' : slug(p.prefix);
  // remove folders this pointer installed last time
  const skillsRoot = path.join(CWD, SKILLS_DIR);
  for (const d of fs.readdirSync(skillsRoot)) {
    const mark = path.join(skillsRoot, d, SOURCE_MARK);
    if (fs.existsSync(mark)) {
      try { if (JSON.parse(fs.readFileSync(mark, 'utf8')).pointer === p.name) fs.rmSync(path.join(skillsRoot, d), { recursive: true, force: true }); } catch (e) { /* ignore */ }
    }
  }
  const installed = [];
  for (const f of folders) {
    const leaf = f === base ? slug(path.basename(p.source).replace(/\.git$/, '')) : slug(path.basename(f));
    const target = prefix ? `${prefix}-${leaf}` : leaf;
    const dst = path.join(skillsRoot, target);
    if (fs.existsSync(dst)) { warn(`${target}: a skill folder with this name already exists and is not from ${p.name}; skipped`); continue; }
    fs.cpSync(f, dst, { recursive: true, filter: (src) => !src.split(path.sep).includes('.git') });
    fs.writeFileSync(path.join(dst, SOURCE_MARK), JSON.stringify({ pointer: p.name, source: p.source, ref: ref || '(default branch)', commit, path: path.relative(tmp, f) || '.', synced: new Date().toISOString() }, null, 2) + '\n');
    const fm = frontmatter(fs.readFileSync(path.join(dst, 'SKILL.md'), 'utf8'));
    const scripts = listFiles(dst).filter((x) => SCRIPT_EXT.test(x)).map((x) => path.relative(dst, x));
    installed.push({ folder: target, name: fm.name || target, scripts });
    if (folders.length <= 40 || flag('verbose')) ok(`${SKILLS_DIR}/${target}  (${fm.description ? String(fm.description).slice(0, 70) : 'no description!'})`);
    if (!fm.description) warn(`${target} has no description, so agents can't tell when to use it`);
    if (scripts.length && (folders.length <= 40 || flag('verbose'))) warn(`${target} contains scripts: ${scripts.join(', ')}. Review them: agents may run what a skill tells them to.`);
    const t = allowedTools(fm);
    if (t) {
      const broad = BROAD_RE.test(t);
      if (broad || folders.length <= 40 || flag('verbose')) warn(`${target} grants itself tools without asking (allowed-tools: ${t.slice(0, 90)})${broad ? '. BROAD: this can bypass the "ask before deploy" safety rules; remove it from include unless you trust it' : ''}`);
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (skippedBroad.length) log(`  - skipped ${skippedBroad.length} BROAD skill(s) because skip-broad is true: ${skippedBroad.join(', ')}`);
  log(`  = ${installed.length} skill(s) installed from ${p.name}`);
  lock[p.name] = { source: p.source, ref: ref || '(default branch)', commit, path: p.path || '', include, exclude, skip_broad: skipBroad, skipped_broad: skippedBroad, skills: installed.map((i) => i.folder), synced: new Date().toISOString() };
  return installed;
}

function skillsSync(onlyName) {
  preflight();
  try { git(['--version']); } catch (e) { throw new Error('git is not installed or not on PATH'); }
  const pointers = findPointers();
  const only = onlyName !== undefined ? onlyName : args[2] && !args[2].startsWith('--') ? args[2] : null;
  const todo = only ? pointers.filter((p) => p.name === only) : pointers;
  if (!todo.length) {
    log(only ? `\nNo pointer skill named "${only}" in ${SKILLS_DIR}/.` : `\nNo git skill pointers found in ${SKILLS_DIR}/. A pointer is a SKILL.md with \`source:\` in its frontmatter (see ${SKILLS_DIR}/README.md).`);
    return;
  }
  log(`\nSyncing ${todo.length} git skill source(s) into ${SKILLS_DIR}/`);
  const lock = exists(LOCK) ? JSON.parse(read(LOCK)) : {};
  let failed = 0;
  for (const p of todo) {
    try { syncPointer(p, lock); } catch (e) { failed++; warn(`${p.name}: ${e.message}`); }
  }
  write(LOCK, JSON.stringify(lock, null, 2) + '\n');
  const n = writeSkillsIndex();
  ok(`${SKILLS_DIR}/SKILLS-INDEX.md written (${n} skills): agents use it to find skills`);
  log(`\n${failed ? failed + ' source(s) failed. ' : ''}Lock file: ${LOCK} (commit it, so everyone gets the same versions).`);
  log('Skills are instructions your agents will follow: review what changed (e.g. git diff .claude/skills) before using them.');
  log('Start a NEW Claude Code conversation so the skills load.\n');
  if (failed) process.exitCode = 1;
}

function skillsList() {
  const dir = path.join(CWD, SKILLS_DIR);
  if (!fs.existsSync(dir)) { log(`\nNo ${SKILLS_DIR}/ folder.\n`); return; }
  const rows = [];
  for (const d of fs.readdirSync(dir)) {
    const f = path.join(dir, d, 'SKILL.md');
    if (!fs.existsSync(f)) continue;
    const fm = frontmatter(fs.readFileSync(f, 'utf8'));
    const mark = path.join(dir, d, SOURCE_MARK);
    let kind = 'team skill';
    if (fs.existsSync(mark)) { const m = JSON.parse(fs.readFileSync(mark, 'utf8')); kind = `from git (${m.pointer} @ ${String(m.commit).slice(0, 8)})`; }
    else if (fm.source) kind = `POINTER → ${fm.source}${fm.ref ? ' @ ' + fm.ref : ' (not pinned)'}`;
    rows.push(`  ${d.padEnd(34)} ${kind}`);
  }
  log(`\nSkills in ${SKILLS_DIR}/:`);
  log(rows.length ? rows.join('\n') : '  (none)');
  const missing = findPointers().filter((p) => !fs.readdirSync(dir).some((d) => {
    const m = path.join(dir, d, SOURCE_MARK);
    try { return fs.existsSync(m) && JSON.parse(fs.readFileSync(m, 'utf8')).pointer === p.name; } catch (e) { return false; }
  }));
  if (missing.length) log(`\n  ! Not synced yet: ${missing.map((p) => p.name).join(', ')}. Run: sf-agents skills sync`);
  log('');
}

function skillsAdd() {
  preflight();
  const url = args[2];
  if (!url || url.startsWith('--')) throw new Error('usage: sf-agents skills add <git-url> [--name <name>] [--ref <tag|commit>] [--path <folder>] [--prefix <prefix>] [--include a,b,c]');
  const name = slug(opt('name') || path.basename(url).replace(/\.git$/, ''));
  const rel = `${SKILLS_DIR}/${name}/SKILL.md`;
  if (exists(rel)) throw new Error(`${rel} already exists`);
  const lines = ['---', `name: ${name}`,
    `description: Pointer to skills kept in a git repo. Not a skill itself; installed by "sf-agents skills sync".`,
    'disable-model-invocation: true', `source: ${url}`,
    `ref: ${opt('ref') || ''}                 # pin a tag or commit`,
    `path: ${opt('path') || ''}                # folder in the repo that holds the skill folders (empty = whole repo)`,
    `prefix: ${opt('prefix') === undefined ? name : ['none', ''].includes(opt('prefix')) ? '""' : opt('prefix')}   # installed as .claude/skills/<prefix>-<skill>/ ("" = original names)`,
    ...(opt('include') ? ['include:', ...opt('include').split(',').map((x) => x.trim()).filter(Boolean).map((x) => `  - ${x}`)] : ['include: []              # only these skill folders (empty = all)']),
    '---', '',
    `# ${name} (git skill source)`, '',
    'This folder only points to skills kept in another git repository.',
    'Run `sf-agents skills sync` to install them next to this folder.', ''];
  write(rel, lines.join('\n'));
  ok(`${rel} created`);
  if (!opt('ref')) warn('no --ref given. Edit `ref:` to pin a tag or commit before syncing for real use.');
  if (!flag('no-sync')) skillsSync(name);
}

// ---------------------------------------------------------------- presets, available, retrieve
const PRESETS = path.join(KIT_DIR, 'presets', 'skills.json');

function skillsPreset() {
  preflight();
  const presets = JSON.parse(fs.readFileSync(PRESETS, 'utf8'));
  const name = args[2] && !args[2].startsWith('--') ? args[2] : 'salesforce';
  const p = presets[name];
  const names = Object.keys(presets).filter((k) => !k.startsWith('_'));
  if (!p || name.startsWith('_')) throw new Error(`no preset "${name}". Available: ${names.join(', ')}`);
  const pointerName = p.pointer || slug(name);
  const rel = `${SKILLS_DIR}/${pointerName}/SKILL.md`;
  if (exists(rel)) {
    const cur = frontmatter(read(rel));
    if (cur.preset === name && !flag('reset')) {
      log(`\n${rel} already uses preset "${name}". Syncing it (your edits to it are kept; add --reset to restore the preset's list).`);
      return skillsSync(pointerName);
    }
    log(`\nSwitching ${rel} from ${cur.preset ? 'preset "' + cur.preset + '"' : 'your own list'} to preset "${name}".`);
    fs.copyFileSync(path.join(CWD, rel), path.join(CWD, SKILLS_DIR, pointerName, 'previous-pointer.md.txt'));
    ok(`previous pointer saved as ${SKILLS_DIR}/${pointerName}/previous-pointer.md.txt`);
  }
  const list = (key, items, comment) => items && items.length ? [`${key}:${comment ? '   # ' + comment : ''}`, ...items.map((x) => `  - ${x}`)] : [`${key}: []${comment ? '   # ' + comment : ''}`];
  const lines = ['---', `name: ${pointerName}`,
    `description: Pointer to ${p.description}. Not a skill itself; installed by "sf-agents skills sync".`,
    'disable-model-invocation: true', `preset: ${name}`, `source: ${p.source}`,
    `ref: ${p.ref}                 # pinned version; change it to upgrade, then run sf-agents skills sync`,
    `path: ${p.path || ''}`, `prefix: "${p.prefix || ''}"           # "" = original skill names`,
    ...list('include', p.include, 'names or wildcards, e.g. platform-*; [] or * = all'),
    ...list('exclude', p.exclude, 'names or wildcards to leave out'),
    `skip-broad: ${p.skip_broad ? 'true' : 'false'}           # true = never install skills that grant themselves shell/deploy access`,
    '---', '', `# ${pointerName} (git skill source)`, '', p.description, '',
    'Edit include / exclude, then run `sf-agents skills sync ' + pointerName + '`.',
    'To see every skill in this repo: `sf-agents skills available ' + pointerName + '`.', ''];
  write(rel, lines.join('\n'));
  ok(`${rel} written from preset "${name}" (version ${p.ref})`);
  return skillsSync(pointerName);
}

function skillsAvailable() {
  preflight();
  const pointers = findPointers();
  const name = args[2] && !args[2].startsWith('--') ? args[2] : pointers[0] && pointers[0].name;
  const p = pointers.find((x) => x.name === name);
  if (!p) throw new Error(pointers.length ? `no pointer named "${name}". Pointers: ${pointers.map((x) => x.name).join(', ')}` : `no git skill pointers yet. Add one first, e.g. "sf-agents skills preset salesforce"`);
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-skill-list-'));
  try {
    const ref = p.ref || '';
    if (ref && !/^[0-9a-f]{7,40}$/i.test(ref)) git(['clone', '--quiet', '--depth', '1', '--branch', ref, p.source, tmp]);
    else { git(['clone', '--quiet', p.source, tmp]); if (ref) git(['checkout', '--quiet', ref], tmp); }
    const base = path.join(tmp, p.path || '');
    const folders = skillFoldersIn(base);
    const include = Array.isArray(p.include) ? p.include : p.include ? [p.include] : [];
    const filter = (opt('filter') || '').toLowerCase();
    log(`\nSkills in ${p.source} @ ${ref || 'default branch'} (${folders.length} total). ✓ = selected by "${p.name}" (installed after sync), BROAD = grants itself shell/deploy access\n`);
    for (const f of folders) {
      const leaf = path.basename(f);
      const fm = frontmatter(fs.readFileSync(path.join(f, 'SKILL.md'), 'utf8'));
      const desc = String(fm.description || '').replace(/\s+/g, ' ');
      if (filter && !(leaf + ' ' + desc).toLowerCase().includes(filter)) continue;
      const at = allowedTools(fm);
      const broad = at && BROAD_RE.test(at);
      const inc = (!include.length || include.includes('*') || matchesAny(leaf, include)) && !matchesAny(leaf, toList(p.exclude).filter(Boolean)) && !(broad && isTrue(p['skip-broad']));
      log(`${inc ? '✓' : ' '} ${leaf.padEnd(52)}${broad ? ' BROAD' : at ? ' tools' : ''}`);
      log(`    ${desc.slice(0, 150)}${desc.length > 150 ? '…' : ''}`);
    }
    log(`\nTo add skills: put their names under include: in ${SKILLS_DIR}/${p.name}/SKILL.md, then run "sf-agents skills sync ${p.name}".`);
    log('Tip: --filter <word> shows only matching skills, e.g. --filter apex\n');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function readConfigOrgs() {
  const rel = 'planner-config/project-config.yaml';
  if (!exists(rel)) throw new Error('planner-config/project-config.yaml not found. Run "sf-agents init" first.');
  const t = read(rel);
  const orgs = [];
  const block = (t.match(/^orgs:\n([\s\S]*?)\n(?=\S)/m) || [])[1] || '';
  for (const chunk of block.split(/\n\s*-\s+/)) {
    const g = (k) => ((chunk.match(new RegExp('(?:^|\\n|-\\s+)\\s*' + k + ':\\s*"?([^"\\n#]*)"?')) || [])[1] || '').trim();
    if (g('name')) orgs.push({ name: g('name'), alias: g('alias'), type: g('type'), access: g('agent_access') });
  }
  const buildName = ((t.match(/^\s+build_org:\s*"?([^"\n#]*)"?/m) || [])[1] || '').trim();
  return { orgs, build: orgs.find((o) => o.name === buildName) };
}

function retrieve() {
  preflight();
  const { build } = readConfigOrgs();
  const alias = opt('org') || (build && build.alias);
  if (!alias) throw new Error('no build org alias in project-config.yaml (orgs → the build org → alias). Authorize the org and set it, or pass --org <alias>.');
  if (!/^[\w.@+-]+$/.test(alias)) throw new Error('unexpected characters in org alias: ' + alias);
  if (build && build.type === 'production' && !opt('org')) throw new Error('the build org is marked production; refusing. Use a sandbox.');
  const run = (c) => { log(`\n> ${c}`); execSync(c, { stdio: 'inherit', cwd: CWD }); };
  log(`\nRetrieving metadata from ${alias} into force-app (this can take several minutes for big orgs)`);
  try {
    run(`sf project generate manifest --from-org ${alias} --output-dir manifest`);
    run(`sf project retrieve start --manifest manifest/package.xml --target-org ${alias} --ignore-conflicts`);
  } catch (e) {
    throw new Error('retrieve failed (see the output above). If a few metadata types fail, remove them from manifest/package.xml and run "sf project retrieve start --manifest manifest/package.xml --target-org ' + alias + '".');
  }
  ok(`metadata from ${alias} is in force-app/`);
}

// ---------------------------------------------------------------- VS Code user tasks
function vscodeUserDirs() {
  const os = require('os');
  const home = os.homedir();
  const bases = process.platform === 'win32' ? [process.env.APPDATA || path.join(home, 'AppData', 'Roaming')]
    : process.platform === 'darwin' ? [path.join(home, 'Library', 'Application Support')]
    : [process.env.XDG_CONFIG_HOME || path.join(home, '.config')];
  const variants = ['Code', 'Code - Insiders', 'VSCodium', 'Cursor'];
  const found = [];
  for (const b of bases) for (const v of variants) if (fs.existsSync(path.join(b, v, 'User'))) found.push(path.join(b, v, 'User'));
  return { found, fallback: path.join(bases[0], 'Code', 'User') };
}
function parseJsonc(txt) {
  const noComments = txt.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => (str ? str : ''));
  return JSON.parse(noComments.replace(/,(\s*[}\]])/g, '$1'));
}
function setupVscode() {
  const ours = parseJsonc(fs.readFileSync(path.join(KIT_DIR, 'vscode', 'tasks.json'), 'utf8')).tasks;
  const { found, fallback } = vscodeUserDirs();
  const dirs = opt('dir') ? [opt('dir')] : found.length ? found : [fallback];
  for (const dir of dirs) {
    const file = path.join(dir, 'tasks.json');
    let cur = { version: '2.0.0', tasks: [] };
    if (fs.existsSync(file)) {
      const txt = fs.readFileSync(file, 'utf8');
      try { cur = parseJsonc(txt); } catch (e) { warn(`${file} could not be read (${e.message}); left unchanged. Add the tasks by hand from vscode/tasks.json.`); continue; }
      if (/\/\/|\/\*/.test(txt)) { fs.writeFileSync(file + '.bak', txt); warn(`${file} had comments; they are not kept. Backup: ${file}.bak`); }
      cur.tasks = Array.isArray(cur.tasks) ? cur.tasks : [];
    }
    const labels = new Set(ours.map((t) => t.label));
    const kept = cur.tasks.filter((t) => !labels.has(t.label) && !/^Salesforce: .*(AI Delivery Agents|Skills)/.test(t.label || ''));
    cur.version = cur.version || '2.0.0';
    cur.tasks = [...kept, ...ours];
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n');
    ok(`${ours.length} Salesforce tasks added to ${file} (${kept.length} of your own tasks kept)`);
  }
  log('\nIn VS Code: Ctrl+Shift+P → "Tasks: Run Task" now lists the Salesforce tasks (reload the window if not).\n');
}

function help() {
  log(`sf-agents v${KIT_VERSION}: Salesforce AI delivery agents (planner, developer, tester, browser)

Once per machine (any folder):
  sf-agents setup-vscode          add the Salesforce tasks to VS Code (Ctrl+Shift+P → Tasks: Run Task)

Run inside an SFDX project folder:
  sf-agents init      add the agents and set up project-config.yaml
  sf-agents update    refresh agent files to this version (keeps your config and learnings)
  sf-agents status    show what is installed
  sf-agents skills                list team skills and git skill sources
  sf-agents skills add <git-url>  add a pointer to a git repo of skills, then sync it
                                  (--name, --ref <tag|commit>, --path <folder>, --prefix, --include a,b,c, --no-sync)
  sf-agents skills sync [name]    download/refresh skills from all pointers (or one)
  sf-agents skills preset [name]  add/switch a skill preset: salesforce (starter), salesforce-core, salesforce-all (--reset)
  sf-agents skills index          rebuild .claude/skills/SKILLS-INDEX.md
  sf-agents skills available [pointer] [--filter word]   list every skill in a pointer's repo (nothing installed)
  sf-agents retrieve [--org alias]  download the build org's metadata into force-app

Options:
  --yes                 accept defaults, ask nothing
  --force               run outside an SFDX project
  --name "<name>" --code <CODE> --client "<client>"
  --build-org <alias> --test-org <alias>
  --deploy-method sfdx_no_git|git_cicd|change_sets|devops_center|hybrid
  --standards           (update) also replace org-standards.md with the kit version`);
}

(async () => {
  try {
    if (cmd === 'init') await init();
    else if (cmd === 'update') update();
    else if (cmd === 'status') status();
    else if (cmd === 'skills' && args[1] === 'sync') skillsSync();
    else if (cmd === 'skills' && args[1] === 'add') skillsAdd();
    else if (cmd === 'skills' && args[1] === 'preset') skillsPreset();
    else if (cmd === 'skills' && args[1] === 'available') skillsAvailable();
    else if (cmd === 'skills' && args[1] === 'index') { preflight(); ok(`${SKILLS_DIR}/SKILLS-INDEX.md written (${writeSkillsIndex()} skills)`); }
    else if (cmd === 'retrieve') retrieve();
    else if (cmd === 'setup-vscode') setupVscode();
    else if (cmd === 'skills') skillsList();
    else help();
  } catch (e) {
    if (rl) rl.close();
    console.error('\nsf-agents failed: ' + e.message);
    process.exit(1);
  }
})();
