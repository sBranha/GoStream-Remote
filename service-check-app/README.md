# Service Check

One double-click before service checks that everything in the booth is on and answering: a green check or a red X for each. Free, from https://techboothapps.com/service-check

It only asks. It never changes anything on a board. It starts blank; you add your own things in Admin, and addresses only show there.

- `*.cs`: the Windows program (.NET Framework, no install needed). `mac/`: the same thing for the Mac, in Go.
- `test.ps1`, `mac/test/`, `fakes.js`, `feed.js`: the tests, with pretend boards.
- Settings: `%LOCALAPPDATA%\\Service Check\\settings.json`. Forgot the Admin PIN: delete that file and load your setup file again.

To release: change the version in `App.cs` (two places), `installer.iss` and `mac/main.go`, and the notes in `NOTES.md`.
