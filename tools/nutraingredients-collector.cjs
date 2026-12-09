'use strict';
const path = require('node:path');
const base = 'https://www.nutraingredients.com';
const website = 'nutraingredients-v2';
const timezone = 'Europe/London';
const groups = [
  { name: 'Suppliers', path: '/News/Suppliers/' },
  { name: 'Research', path: '/News/Research/' },
  { name: 'Markets & trends', path: '/News/Markets-trends/' },
  { name: 'Opinion', path: '/News/Opinion/' },
];
const auditDir = path.join(__dirname, '..', 'runtime', 'nutraingredients-rpa');
const collector = require('./arc-list-collector.cjs').createCollector({ base, website, sourceName: 'NutraIngredients', timezone, groups, auditDir });
const { run } = collector;
if (require.main === module) {
  const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.split('=')[1];
  run({ from: arg('from'), to: arg('to'), verifyPagination: process.argv.includes('--verify-pagination'), onProgress: p => console.error(JSON.stringify(p)) }).then(r => { console.log(JSON.stringify(r, null, 2)); if (!r.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = collector;
