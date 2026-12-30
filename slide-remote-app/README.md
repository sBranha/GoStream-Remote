# Slide Remote

Runs ProPresenter from a computer, an iPad or a phone. Free, from https://techboothapps.com/slide-remote

- `main.go`, `server.go`, `store.go`, `os_*.go`: the program (Windows and Mac). It serves `ui/` and passes a short list of commands to ProPresenter.
- `ui/`: the screens, the same everywhere.
- `android/`: a phone app with the same screens that talks to ProPresenter by itself.
- `test/`: a pretend ProPresenter and the tests. `go build -o slide-remote . && node test/test.js ./slide-remote`

It starts blank. Addresses are only typed in Settings, behind the Admin PIN, and stay on that computer.

To release: change the version in `main.go` and the notes in `NOTES.md`. Not made or supported by Renewed Vision.
