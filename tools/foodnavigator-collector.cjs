'use strict';
const path = require('node:path');
const base = 'https://www.foodnavigator.com';
const website = 'foodnavigator-v2';
const timezone = 'Europe/London';
const groups = [
  { name: 'Supply chain', path: '/News/Supply-chain/' },
  { name: 'Partner Feature · North America', path: '/News/Promotional-features/North-America/', section: '/News/Promotional-features', region: '/Regions/North-America' },
  { name: 'Brands', path: '/News/Brands/' },
  { name: 'Ingredients', path: '/News/Ingredients/' },
  { name: 'Start-ups', path: '/News/Start-ups/' },
  { name: 'Markets', path: '/News/Markets/' },
];
const auditDir = path.join(__dirname, '..', 'runtime', 'foodnavigator-rpa');
const collector = require('./arc-list-collector.cjs').createCollector({ base, website, sourceName: 'FoodNavigator', timezone, groups, auditDir });
const { run } = collector;
if (require.main === module) {
  const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.split('=')[1];
  run({ from: arg('from'), to: arg('to'), verifyPagination: process.argv.includes('--verify-pagination'), onProgress: p => console.error(JSON.stringify(p)) }).then(r => { console.log(JSON.stringify(r, null, 2)); if (!r.complete) process.exitCode = 2; }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = collector;
