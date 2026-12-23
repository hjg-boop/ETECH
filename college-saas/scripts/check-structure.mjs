// Check the actual syntax tree, not a grep of comments or application URL strings.
// Run after npm ci in the frontend (the existing Babel parser is reused).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFrontend = createRequire(path.join(root, 'frontend/package.json'));
const { parse } = requireFrontend('@babel/parser');
const ignored = new Set(['node_modules', 'dist', 'uploads', '.git']);
const codeExtensions = new Set(['.js', '.jsx', '.cjs', '.mjs']);
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (ignored.has(e.name) || e.isSymbolicLink()) return [];
    const absolute = path.join(dir, e.name);
    return e.isDirectory() ? files(absolute) : [absolute];
  });
}
const required = [
  'backend/server.js', 'backend/package.json', 'backend/prisma/schema.prisma',
  'backend/prisma/migrations', 'backend/services/db/prisma.js',
  'frontend/package.json', 'frontend/index.html', 'frontend/src/main.jsx',
  'frontend/src/App.jsx', 'frontend/src/config/api-contract.json',
  'frontend/vercel.json', 'render.yaml', 'docs/README.md'
];
for (const entry of required) assert.ok(fs.existsSync(path.join(root, entry)), 'Missing stable entry: ' + entry);
assert.match(fs.readFileSync(path.join(root, 'render.yaml'), 'utf8'), /^\s*rootDir: college-saas\/backend\s*$/m);
const workflow = path.join(root, '../.github/workflows/route-audit.yml');
assert.equal(fs.readFileSync(workflow, 'utf8'), fs.readFileSync(path.join(root, 'deploy/github-actions/route-audit.yml'), 'utf8'), 'CI template must match the active workflow');
for (const [directory, message] of [
  ['frontend/src/pages', 'Pages belong in feature folders'],
  ['backend/routes', 'Routes belong in backend/modules'],
  ['backend/controllers', 'Controllers belong in backend/modules']
]) {
  const old = path.join(root,directory);
  assert.ok(!fs.existsSync(old) || files(old).length === 0, message);
}
const errors = [];
let sourceCount = 0, references = 0, linkCount = 0;
function check(specifier, filename, line, kind) {
  if (typeof specifier !== 'string' || !/^\.{1,2}(?:\/|$)/.test(specifier)) return;
  references++;
  const absolute = path.resolve(path.dirname(filename), specifier);
  const candidates = kind === 'url' ? [absolute] : [
    absolute, ...['.js','.jsx','.mjs','.cjs','.json','.css'].map(ext => absolute+ext),
    ...['index.js','index.jsx','index.mjs','index.cjs','index.json'].map(name => path.join(absolute,name))
  ];
  // URL literals can reference directories; module imports must resolve to a file.
  if (!candidates.some(p => fs.existsSync(p) && (kind === 'url' || fs.statSync(p).isFile()))) {
    errors.push(path.relative(root,filename)+':'+line+' unresolved '+specifier);
  }
}
const literal = n => n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' && n.expressions.length === 0 ? n.quasis[0].value.cooked : null;
function visit(node, filename) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) visit(n,filename); return; }
  const line=node.loc?.start.line;
  if (['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration','ImportExpression'].includes(node.type)) check(literal(node.source),filename,line,'module');
  if (node.type === 'CallExpression' && (
    node.callee?.name === 'require' || node.callee?.type === 'Import' ||
    (node.callee?.type === 'MemberExpression' && node.callee.object?.name === 'require' && node.callee.property?.name === 'resolve')
  )) check(literal(node.arguments?.[0]),filename,line,'module');
  if (node.type === 'NewExpression' && node.callee?.name === 'URL' &&
    node.arguments?.[1]?.type === 'MemberExpression' &&
    node.arguments[1].object?.type === 'MetaProperty' &&
    node.arguments[1].object.meta?.name === 'import') {
    check(literal(node.arguments[0]),filename,line,'url');
  }
  for (const [key,value] of Object.entries(node)) if (!['loc','start','end','extra','comments','tokens','errors'].includes(key)) visit(value,filename);
}
for (const dir of ['backend','frontend/src','frontend/scripts','frontend/tests']) {
  for (const file of files(path.join(root,dir))) {
    if (!codeExtensions.has(path.extname(file))) continue;
    sourceCount++;
    try {
      visit(parse(fs.readFileSync(file,'utf8'),{sourceType:'unambiguous',plugins:['jsx']}),file);
    } catch (err) {
      errors.push(path.relative(root,file)+': '+err.message);
    }
  }
}
// Verify local documentation links. Historical remote URLs are not fetched.
for (const file of [path.join(root,'README.md'), ...files(path.join(root,'docs')), ...files(path.join(root,'deploy')), ...files(path.join(root,'database'))]) {
  if (!file.endsWith('.md')) continue;
  for (const match of fs.readFileSync(file,'utf8').matchAll(/\]\(([^)\n]+)\)/g)) {
    const target=match[1].split('#')[0];
    if (!target.endsWith('.md') || /^(https?:|mailto:|\/)/.test(target)) continue;
    linkCount++;
    if (!fs.existsSync(path.resolve(path.dirname(file),target))) errors.push(path.relative(root,file)+' broken documentation link '+target);
  }
}
assert.deepEqual(errors, [], 'Resolve all static local imports and documentation links');
console.log(`Structure verified: ${sourceCount} source files, ${references} static local references, ${linkCount} local documentation links; deployment entry paths and CI template match.`);
