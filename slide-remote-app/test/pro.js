// A pretend ProPresenter that stays up. node test/pro.js <port> <a settings folder to fill in>
const F = require('./fake-pro.js'), fs = require('fs'); fs.mkdirSync(process.argv[3], { recursive: true }); fs.writeFileSync(process.argv[3] + '/settings.json', JSON.stringify({ Pro: '127.0.0.1:' + process.argv[2] })); F.srv.listen(+process.argv[2], '127.0.0.1');
