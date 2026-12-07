# GoStream Remote website

The public page at the Vercel project **gostream-remote** (separate from aminoexchange).
Deployed to Vercel as plain files (index.html, demo/index.html). Pictures load from this folder through jsDelivr, and /demo/ loads `ui/index.html` from GitHub the same way, so the online demo is always the current app in demo mode.
Download buttons look up the newest GitHub release in the visitor's browser.

Picture links are pinned to a commit (`@<sha>`), not `@main`: jsDelivr keeps `@main` files for up to a week, so a picture that was replaced kept showing the old one. After changing a picture, push it, then point the links at the new commit.
