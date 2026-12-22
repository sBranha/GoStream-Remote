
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
    ]},
    capturepace: { title: 'CapturePace', for: 'Setup guide · Cameras and SD cards', ico: '/img/capturepace.svg', dl: '/capturepace#download', parts: [
      { id: "setup", tab: "Set up", h: "Install and set up", intro: "About five minutes, once.", body: steps([["Install it", "Get the Windows or Mac version from the <a class=\"textlink\" href=\"/capturepace#download\">download section</a>.", "Windows may say it protected your PC: choose <b>More info</b>, then <b>Run anyway</b>. On a Mac, drag it to Applications, then right-click it and choose <b>Open</b> the first time."], ["Choose where photos go", "In <b>Settings</b>, under <b>Save photos to</b>, pick your main photos folder. Every event gets its own folder inside it."], ["Add your categories", "The things you shoot: Sunday Service, Youth Night, Basketball. Remove any you don't need."], ["Pick a date style", "It starts out like Basketball 12-11-26. You can pick another style or type your own."], ["Choose file types", "RAW + JPEG, only RAW, or only JPEG."], ["If you want them", "A backup copy on a second drive, renaming the photos after the event, a finish sound, and ejecting the card when it's done are all in Settings too."]]) },
      { id: "import", tab: "Import", h: "Import a card", intro: "The everyday part. Plug in, click, walk away.", body: steps([["Plug in", "Put the card in a card reader, or on Windows plug the camera in by USB and turn it on. CapturePace opens and shows how many new photos it found."], ["Check the events", "If there was a long break between shots, it splits the card into two events. To split it yourself, click a photo and press <b>Split here</b>. <b>Remove split</b> joins them again."], ["Click a category for each event", "The folder name shows underneath."], ["Click Import", "It makes sure there's room, copies everything and checks each copy's size against the card. Nothing is deleted from your card."], ["Unplug when it says so", "For a card reader, press <b>Eject card</b> first."]]) + "<p class=\"intro\" style=\"margin-top:14px\">Photos you already imported are skipped, so it's fine to plug the same card in again.</p>" },
      { id: "flickr", tab: "Flickr", h: "Send to Flickr", intro: "If you want it. Photos go into an album named after the event, oldest first, at full size.", body: steps([["Get your free key", "Go to <a class=\"textlink\" href=\"https://www.flickr.com/services/apps/create/apply/\" target=\"_blank\" rel=\"noopener\">Flickr's app page</a>, choose <b>Non-Commercial</b> and fill in the short form. Flickr gives you a Key and a Secret."], ["Connect", "In <b>Settings</b>, under <b>Flickr</b>, paste the Key and Secret and connect. Flickr opens in your browser. Approve CapturePace, then copy the code it shows back into the app."], ["Turn it on for an import", "On the import screen, switch on <b>Send to Flickr</b> before you click Import."], ["Send older photos", "In <b>History</b>, press Upload to Flickr on a past import, or pick any folder."], ["Share the album", "When the upload finishes, the album link is already copied. Paste it anywhere."]]) + "<p class=\"intro\" style=\"margin-top:14px\">A Flickr album holds up to 999 photos here. A bigger event continues in a second album.</p>" },
      { id: "cloud", tab: "Cloud", h: "Dropbox, OneDrive, Google Drive or SmugMug", intro: "If you want it, and you can use more than one.", body: steps([["Get a key for the service, once", "The next four pages show how for each one."], ["Connect it", "In <b>Settings</b>, under <b>Cloud uploads</b>, paste the key and press Connect."], ["Turn it on for an import", "On the import screen, under <b>Also send to</b>, switch on the ones you want before you click Import."], ["What goes where", "Dropbox, OneDrive and Google Drive get a full copy of each event folder, inside a folder called CapturePace. SmugMug gets the JPEGs in an unlisted album."]]) + "<p class=\"intro\" style=\"margin-top:14px\">Photos already uploaded are skipped, so you can safely run it again.</p>" },
      { id: "dropbox", tab: "Dropbox key", h: "Get a Dropbox key", intro: "About 3 minutes, once.", body: steps([["Create the app", "Go to <a class=\"textlink\" href=\"https://www.dropbox.com/developers/apps\" target=\"_blank\" rel=\"noopener\">dropbox.com/developers/apps</a> and click <b>Create app</b>. Choose <b>Scoped access</b> and <b>Full Dropbox</b>, give it a name of your own, and click <b>Create app</b>."], ["Turn on permissions", "Open the <b>Permissions</b> tab, tick <kbd>files.content.write</kbd>, <kbd>files.content.read</kbd>, <kbd>files.metadata.read</kbd> and <kbd>account_info.read</kbd>, then click <b>Submit</b>."], ["Add the return address", "On the <b>Settings</b> tab, under OAuth 2 Redirect URIs, type <kbd>http://localhost:53682/</kbd> and click <b>Add</b>."], ["Connect", "Copy the <b>App key</b> from the Settings tab, paste it under Dropbox in CapturePace, and click <b>Connect</b>. Click <b>Allow</b> in your browser."]]) },
      { id: "onedrive", tab: "OneDrive key", h: "Get a OneDrive key", intro: "About 3 minutes, once. Works with a personal Microsoft account.", body: steps([["Register the app", "Go to <a class=\"textlink\" href=\"https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade\" target=\"_blank\" rel=\"noopener\">Microsoft Entra, App registrations</a>, sign in, and click <b>New registration</b>."], ["Fill it in", "Name it CapturePace. Under Supported account types, choose the one that includes personal Microsoft accounts. Under Redirect URI, pick <b>Public client/native (mobile &amp; desktop)</b> and type <kbd>http://localhost</kbd>. Click <b>Register</b>."], ["Connect", "Copy the <b>Application (client) ID</b>, paste it under OneDrive in CapturePace, and click <b>Connect</b>. Sign in in your browser and click <b>Accept</b>."]]) },
      { id: "gdrive", tab: "Google Drive key", h: "Get a Google Drive key", intro: "About 5 minutes, once.", body: steps([["Make a project", "Go to <a class=\"textlink\" href=\"https://console.cloud.google.com/\" target=\"_blank\" rel=\"noopener\">console.cloud.google.com</a>, create a project called CapturePace, then search for <b>Google Drive API</b> and click <b>Enable</b>."], ["Set up sign-in", "Open <b>Google Auth Platform</b> (OAuth consent screen). Choose <b>External</b>, give it the name CapturePace and your email, and save. Then, under <b>Audience</b>, click <b>Publish app</b>. If you skip that, Google signs CapturePace out every 7 days."], ["Create the key", "Under <b>Clients</b>, click <b>Create client</b>, choose <b>Desktop app</b>, and click <b>Create</b>. Copy the Client ID and Client secret."], ["Connect", "Paste both under Google Drive in CapturePace and click <b>Connect</b>. If Google says it hasn't verified the app, click <b>Advanced</b>, then <b>Go to CapturePace</b>. That's expected, because the key is your own."]]) + "<p class=\"intro\" style=\"margin-top:14px\">CapturePace only asks to see the files it creates, not the rest of your Drive.</p>" },
      { id: "smugmug", tab: "SmugMug key", h: "Get a SmugMug key", intro: "You need a SmugMug account for this.", body: steps([["Apply for a key", "Sign in to SmugMug and go to <a class=\"textlink\" href=\"https://api.smugmug.com/api/developer/apply\" target=\"_blank\" rel=\"noopener\">SmugMug's developer page</a>. Fill in the short form and you get a key and secret."], ["Connect", "Paste them under SmugMug in CapturePace, click <b>Connect</b>, and approve it in your browser."], ["Paste the code", "SmugMug shows a short code. Paste it into CapturePace and click <b>Finish</b>."]]) },
      { id: "help", tab: "Not found?", h: "If a camera isn't found", intro: "Most of the time it's one camera setting.", body: steps([["Check the USB setting on the camera", "On a Sony: <b>Menu › Setup › USB Connection › Mass Storage</b>. On other cameras, look for a USB or PC connection setting and try Mass Storage or MTP."], ["See what the computer sees", "In CapturePace, open <b>Settings</b> and look at <b>USB devices the computer sees</b>. Press <b>Check again</b> after you change a setting."], ["Use a card reader", "Put the card in a card reader. On a Mac, this is the way to do it for now."]]) }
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
    document.getElementById('g-ico').src = (cur.ico.charAt(0) === '/' ? '' : CDN) + cur.ico;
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
    var m = /^#guide-(gostream|switch|v8|capturepace)(?:-([a-z]+))?$/.exec(location.hash);
    if (m) open(m[1], m[2]);
    // addresses the old CapturePace page used, which the installed app still opens
    var c = location.pathname.replace(/\.html$/, '') === '/capturepace' && /^#(?:cloud-)?(dropbox|onedrive|gdrive|smugmug|cloud|flickr|import|setup|help|guide)$/.exec(location.hash);
    if (c) open('capturepace', c[1] === 'guide' ? 'setup' : c[1]);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#guide-"]');
    if (!a || dlg.contains(a)) return;
    e.preventDefault(); location.hash = a.getAttribute('href'); fromHash();
  });
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
