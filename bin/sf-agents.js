#!/usr/bin/env node
/*
 * sf-agents: add the Salesforce AI delivery agents to an SFDX project.
 *
 *   sf-agents init     install agents + set up project-config.yaml (asks a few questions)
 *   sf-agents update   refresh agent files to this kit's version (keeps your config and learnings)
 *   sf-agents status   show what is installed and what is missing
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
];
// Company file: created on init; replaced on update only with --standards.
const STANDARDS = 'planner-config/org-standards.md';
const IGNORE_LINES = ['.sf-planner-tmp/', '.sf-tester-tmp/'];

// ---------------------------------------------------------------- helpers
const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith('--') ? args[0] : 'help';
function opt(name) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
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
  if (exists('planner-config/project-config.yaml')) {
    const cfg = read('planner-config/project-config.yaml');
    const tplKeys = [...fs.readFileSync(path.join(TEMPLATE, 'planner-config/project-config.yaml'), 'utf8').matchAll(/^(\w+):\s*$/gm)].map((m) => m[1]);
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
  log('');
}

function help() {
  log(`sf-agents v${KIT_VERSION}: Salesforce AI delivery agents (planner, developer, tester, browser)

Run inside an SFDX project folder:
  sf-agents init      add the agents and set up project-config.yaml
  sf-agents update    refresh agent files to this version (keeps your config and learnings)
  sf-agents status    show what is installed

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
    else help();
  } catch (e) {
    if (rl) rl.close();
    console.error('\nsf-agents failed: ' + e.message);
    process.exit(1);
  }
})();
