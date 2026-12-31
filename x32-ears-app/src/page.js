'use strict';
const fs = require('fs');
const path = require('path');
const { version } = require('../package.json');
const r = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
/** The singer's page, put together from the same pieces as the practice version. */
module.exports = () =>
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="X32 Ears"><link rel="manifest" href="/manifest.json"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png"><meta name="theme-color" content="#0F1216"></head><body>' +
  r('ui/head.html') + '<script>window.FRONT=null;window.VER=' + JSON.stringify(version) + ';' + r('src/mix.js') + '</script><script>{' + r('ui/live.js') + r('ui/app.js') + 'begin();levels()}</script></body></html>';
