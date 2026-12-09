// TypeScript paths do not change CommonJS require paths. Resolve them in the distributable.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../dist/server');
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name.endsWith('.js')) {
      const source = fs.readFileSync(file, 'utf8');
      const updated = source.replace(/require\(["']@(server|shared)\/([^"']+)["']\)/g, (_match, scope, modulePath) => {
        let relative = path.relative(path.dirname(file), path.join(root, scope, modulePath)).split(path.sep).join('/');
        if (!relative.startsWith('.')) relative = './' + relative;
        return `require(${JSON.stringify(relative)})`;
      });
      if (updated !== source) fs.writeFileSync(file, updated);
    }
  }
}
walk(root);
