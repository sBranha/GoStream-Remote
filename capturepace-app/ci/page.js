// Prints what CapturePace's window says. With words: waits until all of them show.
const want = process.argv.slice(2);
(async () => {
  let text = ''; let ran = false;
  for (let i = 0; i < (+process.env.TRIES || 40); i++) {
    try {
      const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => x.type === 'page');
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      text = await new Promise((ok, no) => { ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: (process.env.RUN && !ran ? (ran = true, process.env.RUN + ';') : '') + 'document.body.innerText' } })); ws.onmessage = (m) => ok(JSON.parse(m.data).result.result.value); ws.onerror = no; setTimeout(no, 4000); });
      ws.close();
      if (text.trim() && want.every((w) => text.includes(w))) { console.log(text.replace(/\s*\n\s*/g, ' | ').slice(0, 600)); process.exit(0); }
    } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log('NOT SEEN:', want.join(', '), '| it says:', text.replace(/\s*\n\s*/g, ' | ').slice(0, 600)); process.exit(1);
})();
