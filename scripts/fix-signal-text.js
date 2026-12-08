// One-shot: lime text on light surfaces -> AA olive token, preserving brand dots.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'frontend', 'angular-app', 'src', 'app');
const keepLime = [
  '.brand .dot { color: var(--signal-text); }',
  '.brand-dot { color: var(--signal-text); }',
  '.tabbar a.ai svg { color: var(--signal-text); }',
];
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.ts')) {
      let s = fs.readFileSync(p, 'utf8');
      let out = s.split('color: var(--signal);').join('color: var(--signal-text);');
      for (const k of keepLime) out = out.split(k).join(k.replace('-text', ''));
      if (out !== s) { fs.writeFileSync(p, out); console.log('updated', path.relative(root, p)); }
    }
  }
}
walk(root);
