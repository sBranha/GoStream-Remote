
(function () {
  var CDN = 'https://cdn.jsdelivr.net/gh/sBranha/GoStream-Remote@5ed956d72481613d977063ad45fef7ace935f820/website/img/';
  function steps(a) { return '<ol class="steps">' + a.map(function (x) { return '<li><b>' + x[0] + '</b>' + x.slice(1).map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</li>'; }).join('') + '</ol>'; }
  var GUIDES = {
    gostream: { title: 'GoStream Remote', for: 'Setup guide · OSEE GoStream', ico: 'icon-gostream.png', dl: '/gostream-remote#download', parts: [
      { id: 'booth', tab: 'Booth computer', h: 'Set up the booth computer', intro: 'One computer in the tech booth talks to the GoStream. Every other screen connects to it.', body: steps([
        ['Download and install', 'Get the Windows or Mac version from the <a class="textlink" href="/gostream-remote#download">download section</a>.', 'Windows may say the publisher is unknown: choose <b>More info</b>, then <b>Run anyway</b>. On a Mac, right-click the app and choose <b>Open</b> the first time.'],
        ['Choose "This is the booth computer"', 'Give it a name the other screens will see, like "Tech Booth". Add a PIN if you want to keep visitors on the guest Wi-Fi out.'],
        ['Pick your GoStream', 'The booth computer must be on the same network as the switcher. The app lists the GoStreams it finds; pick yours.'],
        ['Keep it awake', 'Set the computer not to sleep. Leave "Start this app automatically" on so it\'s ready every Sunday.']]) },
      { id: 'screens', tab: 'Phones & computers', h: 'Add phones and other computers', intro: 'Use the same app on a computer in the back or on an Android phone or tablet.', body: steps([
        ['Install the app', 'Windows, Mac or Android. On Android, allow installs from your browser when it asks.'],
        ['Choose "Control the switcher from another room"', 'The app finds the booth computer on the Wi-Fi by itself. Tap it.'],
        ['Not in the list?', 'Type the booth computer\'s address and port <kbd>8733</kbd>. The booth computer shows its address at the bottom of its window, or under Switchers.'],
        ['Enter the PIN', 'Only if you set one on the booth computer.']]) + '<p class="g-tip">Every screen stays in step: press CUT on one and all of them change.</p>' },
      { id: 'mvv', tab: 'Multiview video', h: 'See the multiview on phones and computers', intro: 'The booth computer captures the switcher\'s multiview and shares it with every screen that\'s connected.',
        body: '<div class="g-need"><b>You need:</b>&nbsp;a USB HDMI capture device (the kind that shows up like a webcam) and an HDMI cable.</div>' + steps([
        ['Connect the multiview output', 'Run an HDMI cable from the GoStream\'s multiview HDMI output to the capture device. If that output is set to something else, set it to Multiview in the switcher\'s output settings.'],
        ['Plug the capture device into the booth computer', 'Use a USB 3 port if you have one.'],
        ['Pick it in the Multiview panel', 'On the booth computer, open GoStream Remote. In the <b>Multiview</b> panel, pick the capture device from the first list. Not there? Choose <b>Find capture devices…</b>.', 'A Mac asks to allow camera access the first time: click <b>OK</b>. The app remembers the device and turns it back on by itself.'],
        ['Choose the quality', '<b>Medium</b> for the church Wi-Fi. <b>Low</b> for phones watching from outside the church.'],
        ['Leave "Send to phones & computers" on', 'Phones and other computers see the Multiview panel at the top by themselves. Tap <b>Full screen</b> for the whole picture.']]) +
        '<p class="g-tip">The booth panel shows <b>Ready · nobody watching yet</b> until someone opens it, then <b>LIVE</b> and how many are watching. It only sends while someone is watching. The booth window can be minimized, but keep the app running.</p>' },
      { id: 'cams', tab: 'PTZ cameras', h: 'Add your PTZ cameras', intro: 'PTZOptics cameras and most Sony-style VISCA-over-IP cameras.', body: steps([
        ['Open PTZ cameras › Edit cameras', 'On the booth computer.'],
        ['Add each camera', 'Type a name and the camera\'s IP address. PTZOptics cameras use VISCA over UDP port 1259 or TCP port 5678.'],
        ['Save presets', 'Move the camera where you want it and save it to a preset button. Every screen gets the same cameras and presets.']]) +
        '<p class="g-tip">Auto-tracking buttons show up for PTZOptics Move SE and Move cameras.</p>' },
      { id: 'deck', tab: 'Stream Deck', h: 'Add the Stream Deck keys', intro: 'For an Elgato Stream Deck plugged into the booth computer.', body: steps([
        ['Download the Stream Deck plugin', 'It\'s in the <a class="textlink" href="/gostream-remote#download">download section</a>.'],
        ['Double-click the plugin file', 'The Stream Deck app adds the GoStream Remote keys.'],
        ['Drag keys onto your Stream Deck', 'Cameras, CUT, AUTO, scenes and more. The plugin updates along with the app.']]) },
      { id: 'home', tab: 'From home', h: 'Control it from outside the church', intro: 'Never open the switcher, the cameras or the booth computer to the internet. Use a private network like Tailscale instead.', body: steps([
        ['Install Tailscale on the booth computer', 'Sign in with the church\'s account.'],
        ['Install Tailscale on your phone or computer', 'Sign in with the same account.'],
        ['Connect GoStream Remote over Tailscale', 'Choose "Control the switcher from another room" and type the booth computer\'s Tailscale address with port <kbd>8733</kbd>.'],
        ['Set a PIN', 'Recommended whenever you control it from outside.']]) + '<p class="g-tip">Watching the multiview from home? Set its quality to <b>Low</b>.</p>' }
    ]},
    switch: { title: 'GoStream Switch', for: 'Setup guide · Android', ico: 'icon-gostream.png', dl: '/gostream-switch#switch', parts: [
      { id: 'install', tab: 'Install', h: 'Install on your phone', intro: 'Android 8 or later. No booth computer needed.', body: steps([
        ['Download the app', 'Get it from the <a class="textlink" href="/gostream-switch#switch">GoStream Switch section</a> on your phone.'],
        ['Allow the install', 'Android asks to allow installs from your browser the first time. Allow it, then tap <b>Install</b>.'],
        ['Updates', 'The app tells you when there\'s a new version. Tap <b>Update</b>.']]) },
      { id: 'connect', tab: 'Connect', h: 'Connect to the GoStream', intro: 'Your phone needs to be on the same Wi-Fi as the switcher.', body: steps([
        ['Open GoStream Switch', 'It lists the GoStreams it finds on the Wi-Fi.'],
        ['Tap your switcher', 'Program and preview show with the input names from the switcher.'],
        ['Not in the list?', 'Type the switcher\'s IP address and port <kbd>19010</kbd>. The address is in the switcher\'s network settings.']]) + '<p class="g-tip">If it won\'t connect, update the GoStream to the newest firmware from OSEE.</p>' },
      { id: 'home', tab: 'From home', h: 'Switch from outside the church', intro: 'Never open the switcher to the internet. Use Tailscale or a VPN.', body: steps([
        ['Set up Tailscale at church', 'Tailscale needs something at the church to reach the switcher, like a computer or an old Android phone set up as a subnet router.'],
        ['Install Tailscale on your phone', 'Sign in with the same account.'],
        ['Type the switcher\'s address', 'In GoStream Switch, type the switcher\'s IP address and port <kbd>19010</kbd>.']]) }
    ]},
    v8: { title: 'V-8HD Controller', for: 'Setup guide · Roland V-8HD', ico: 'icon-v8hd.png', dl: '/v8hd-controller#v8download', parts: [
      { id: 'booth', tab: 'Booth computer', h: 'Set up the booth computer', intro: 'The booth computer plugs into the V-8HD by USB. Every other screen connects to it.', body: steps([
        ['Download and install', 'Get the Windows or Mac version from the <a class="textlink" href="/v8hd-controller#v8download">download section</a>. Windows may say the publisher is unknown: choose <b>More info</b>, then <b>Run anyway</b>.'],
        ['Plug in the USB cable', 'Connect the computer to the V-8HD\'s USB port.'],
        ['Choose "This computer is plugged into the V-8HD"', 'Then pick the switcher in the Device list. Add a PIN if you want.'],
        ['Not found?', 'Check the cable and that the switcher is on. On Windows, install the V-8HD USB driver from Roland\'s support site. Update the V-8HD to firmware 3.11 or later.'],
        ['Keep it awake', 'Set the computer not to sleep.']]) },
      { id: 'screens', tab: 'Phones & computers', h: 'Add phones and other computers', intro: 'Remote computers and Android phones find the booth computer on the Wi-Fi by themselves.', body: steps([
        ['Install the app', 'Windows, Mac or Android.'],
        ['Pick the booth computer', 'It shows up in the list. Enter the PIN if you set one.'],
        ['iPhone?', 'Open the booth computer\'s address in Safari.']]) },
      { id: 'cams', tab: 'PTZ cameras', h: 'Add your PTZ cameras', intro: 'PTZOptics cameras and most Sony-style VISCA-over-IP cameras.', body: steps([
        ['Open the PTZ panel and choose Edit cameras', 'On the booth computer.'],
        ['Add each camera', 'Type a name and the camera\'s IP address.'],
        ['Pop it out', 'The PTZ panel can be popped out into its own window.']]) }
    ]}
  };
  var dlg = document.getElementById('guide'), cur = null, idx = 0;
  if (!dlg || !dlg.showModal) return;
  function show(i) {
    idx = Math.max(0, Math.min(i, cur.parts.length - 1));
    var p = cur.parts[idx];
    [].forEach.call(document.querySelectorAll('#g-tabs button'), function (b, k) { b.setAttribute('aria-selected', k === idx ? 'true' : 'false'); if (k === idx && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    document.getElementById('g-body').innerHTML = '<h3>' + p.h + '</h3><p class="intro">' + p.intro + '</p>' + p.body;
    document.getElementById('g-body').scrollTop = 0;
    document.getElementById('g-prev').style.visibility = idx ? 'visible' : 'hidden';
    var nx = document.getElementById('g-next');
    nx.textContent = idx < cur.parts.length - 1 ? 'Next: ' + cur.parts[idx + 1].tab + ' →' : 'Download';
    try { history.replaceState(null, '', '#guide-' + cur.key + '-' + p.id); } catch (e) {}
  }
  function open(key, part) {
    cur = GUIDES[key]; if (!cur) return; cur.key = key;
    document.getElementById('g-ico').src = CDN + cur.ico;
    document.getElementById('g-for').textContent = cur.for;
    document.getElementById('g-title').textContent = cur.title;
    document.getElementById('g-tabs').innerHTML = cur.parts.map(function (p, k) { return '<button role="tab" data-k="' + k + '">' + p.tab + '</button>'; }).join('');
    var i = 0; cur.parts.forEach(function (p, k) { if (p.id === part) i = k; });
    if (!dlg.open) dlg.showModal();
    show(i);
  }
  function close() { if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', function () { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} });
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) return close();
    var t = e.target.closest('button,a');
    if (!t) return;
    if (t.id === 'g-close') return close();
    if (t.id === 'g-prev') return show(idx - 1);
    if (t.id === 'g-next') { if (idx < cur.parts.length - 1) return show(idx + 1); close(); location.href = cur.dl; return; }
    if (t.dataset.k) return show(+t.dataset.k);
    if (t.tagName === 'A' && (t.getAttribute('href') || '').charAt(0) === '#') { close(); }
  });
  function fromHash() {
    var m = /^#guide-(gostream|switch|v8)(?:-([a-z]+))?$/.exec(location.hash);
    if (m) open(m[1], m[2]);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#guide-"]');
    if (!a || dlg.contains(a)) return;
    e.preventDefault(); location.hash = a.getAttribute('href'); fromHash();
  });
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
