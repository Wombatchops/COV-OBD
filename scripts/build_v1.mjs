// Builds COV_Overall_Business_Dashboard_v<N>.html (one self-contained file) from src/app_v1.html + src/cov_core_v1.js + the logo.
// Usage: node scripts/build_v1.mjs   (N = APP_VERSION in src/app_v1.html)
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/app_v1.html', 'utf8');
const core = readFileSync(root + 'src/cov_core_v1.js', 'utf8');
const logo = 'data:image/webp;base64,' + readFileSync(root + 'assets/cov_logo_white_v1.webp').toString('base64');
const v = +(app.match(/const APP_VERSION = (\d+)/) || [])[1];
if (!v) throw new Error('APP_VERSION not found');
if (!app.includes('/*%%CORE%%*/') || !app.includes('%%LOGO_WHITE%%')) throw new Error('placeholders missing');
const out = app.replace('/*%%CORE%%*/', () => core).replace('%%LOGO_WHITE%%', logo);
const name = `COV_Overall_Business_Dashboard_v${v}.html`;
writeFileSync(root + name, out);
console.log(`wrote ${name} (${(out.length / 1024).toFixed(0)} KB)`);
