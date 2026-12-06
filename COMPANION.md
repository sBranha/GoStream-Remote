# Bitfocus Companion, Stream Deck and GoStream Remote

Status for v1.5.9: **investigated, not hardware-tested.** Companion is optional. Nobody has to install it to use GoStream Remote.

## Two different things

| | What it is | What it talks to |
|---|---|---|
| **Companion's OSEE GoStream Series module** (made by Bitfocus/OSEE, not by GoStream Remote) | Companion connects **straight to the switcher** | Switcher control port (GSP over TCP, port 19010) |
| **GoStream Remote's own Stream Deck plugin** (in `streamdeck/`, ships with every release) | The Elgato Stream Deck app talks to the **booth computer** | GoStream Remote booth host (port 8733) |

The OSEE module supports the GoStream Deck and Duet from firmware 2.3.0, and the Duet 8 ISO from firmware 2.1.0 (per the module's README). Your switchers are on 2.4.1 (Duet, LOUNGE) and 2.1.0 (Duet 8 ISO, LIVESTREAM), so both are within that range. That module working with the switcher is **not** proof that it works together with GoStream Remote.

## Can Companion and GoStream Remote control the same switcher at the same time?

What we know:

- The GoStream protocol has no login or session ownership. The switcher **pushes** a message to its clients whenever something changes, including hardware button presses.
- GoStream Remote doesn't keep its own idea of what's on program/preview. It shows whatever the switcher last pushed, so a CUT done from Companion appears in GoStream Remote the same way a button press on the switcher does.
- You've already run GoStream Remote, OSEE's own app and another control app connected at once.
- New automated test in v1.5.9 (`test/host.test.js`, "another controller on the same switcher"): a second client sends CUT and Record straight to a simulated switcher, and GoStream Remote's booth sees the new program, preview and recording state. **This used the simulator, not real hardware.**

Not yet verified on real hardware:

- How many simultaneous TCP clients each model accepts (Duet vs Duet 8 ISO).
- That every state change Companion makes is pushed to the other clients (some settings might only be pushed to the client that changed them).
- What happens if both press CUT/AUTO at the same instant (expected: two transitions, like pressing the hardware button twice).

There are no duplicate commands by design: each app only sends what its own buttons ask for, and neither app repeats the other's commands.

## Recommended setups

1. **No Companion (default).** Use GoStream Remote's own Stream Deck plugin. It already has Program, Preview, CUT, AUTO, FTB, keys/DSK, Record, Go live, Scenes, Lower thirds, Multi Source layouts, PTZ presets and follow, with program/preview tally on the keys.
2. **Companion for the switcher, GoStream Remote for everything else.** Add the OSEE GoStream Series connection in Companion with the switcher's IP. GoStream Remote follows along. Test this before a service (checklist below).
3. **Companion buttons that drive GoStream Remote itself**, for GoStream Remote-only features (Scenes, lower-third pages, PTZ): use Companion's *Generic HTTP Requests* module against the booth computer:
   - URL: `http://BOOTH-IP:8733/api/cmd`, method POST, content type JSON
   - Headers: `X-GSR: 1` and, if you set a PIN, `X-PIN: 1234`
   - Body examples:
     - CUT: `{"type":"gsp","id":"cutTransition","t":"set","value":[]}`
     - AUTO: `{"type":"gsp","id":"autoTransition","t":"set","value":[]}`
     - Preview a source: `{"type":"gsp","id":"pvwIndex","t":"set","value":[SOURCE_ID]}`
     - Start program recording: `{"type":"gsp","id":"recordStart","t":"set","value":[0]}` (ISO: `[1]`), stop: `{"type":"gsp","id":"recordStop","t":"set","value":[]}`
   - Tally/state for polling: `GET http://BOOTH-IP:8733/api/state` (add `?pin=1234` with a PIN) returns `{ connected, switcher, program, preview, recording, streaming }`.

A dedicated Companion module for GoStream Remote isn't needed for v1.5.9. The OSEE module already covers direct switching with feedbacks, and the HTTP API above covers GoStream Remote-only features. Building one would only be worth it if you start using Companion and want Scenes and PTZ follow with proper feedbacks.

## Hardware test checklist (Companion)

Do these with the switcher **not** live, or with permission during a rehearsal:

1. Install Companion, add *OSEE: GoStream Series*, enter the switcher IP. Confirm it connects while GoStream Remote is also connected.
2. In Companion, change Preview, then CUT. GoStream Remote (booth, a phone and a Mac) should show the new Program/Preview within a second.
3. In GoStream Remote, change Preview and CUT. Companion's tally feedbacks should follow.
4. Start and stop recording from Companion. GoStream Remote's Record button and timer should follow, and the Recording Manager should refuse to copy while it's recording.
5. Unplug the switcher's network cable for 10 s and plug it back. Both should reconnect on their own.
6. Run a Scene from the GoStream Remote Stream Deck plugin while Companion is connected. Nothing should be sent twice.
