# Window Spots
A little Windows program that remembers where windows go and puts them back. **Save this layout** once, then **Put them back** any time.
It keeps the window names, programs and positions in `%LOCALAPPDATA%\Window Spots\layout.json`. Nothing goes over the network.
The workflow `window-spots.yml` builds it, tests it on real windows, and releases it as `window-spots-v<version>` (never "latest": that belongs to GoStream Remote). The version is in `App.cs`.
