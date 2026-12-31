'use strict';
// No paid Apple account, so the app signs itself. Without this a Mac calls a download "damaged".
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async (c) => {
  if (c.electronPlatformName !== 'darwin') return;
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', path.join(c.appOutDir, c.packager.appInfo.productFilename + '.app')], { stdio: 'inherit' });
};
