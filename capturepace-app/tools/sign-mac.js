// Mac: a whole ad-hoc signature, once, on the finished universal app.
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async (c) => {
  if (c.electronPlatformName !== 'darwin' || /-temp$/.test(c.appOutDir)) return;
  const app = path.join(c.appOutDir, `${c.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
};
