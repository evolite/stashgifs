const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const outDir = path.join(root, 'stashgifs', 'app', 'assets', 'fonts');
fs.mkdirSync(outDir, { recursive: true });

for (const family of ['manrope', 'space-grotesk', 'sora']) {
  for (const subset of ['latin', 'latin-ext']) {
    const name = `${family}-${subset}-wght-normal.woff2`;
    fs.copyFileSync(path.join(root, 'node_modules', '@fontsource-variable', family, 'files', name), path.join(outDir, name));
  }
}
