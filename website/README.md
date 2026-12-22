# Tech Booth Apps website

The live site (gostream-remote.vercel.app) is now the multi-page site in the **`site/`** folder, deployed by the Vercel project **gostream-remote** with Root Directory `site`.

- Pages: home (Switchers / Lighting / Sound / Contact), one page per app.
- `site.css`, `guides.js` (setup guides), `dl.js` (download buttons: GitHub releases for GoStream Remote, GoStream Switch and V-8HD Controller; the Software-Updates feed for Hog Remote and WING Easy Mode).
- `stage-designer.html/.js/.css` and `stage-gear.js` (instruments, stands and furniture, drawn in cm): Stage Designer (under Lighting), a planning tool that runs in the browser. Its lights are redrawn from `stage-designer-parts` in the Hog-Remote repo; photos and looks stay in the visitor's browser unless they press Share.
- `../stage-designer-app/`: Stage Designer as a Windows and Mac program (the same page in its own window). `.github/workflows/stage-designer.yml` builds it; raise its `version` to release, and it updates itself.
- `stage-fixtures.js`: real lights and their beam angles. Add a line to add a light; use the maker's spec sheet.
- `api/share.js` + `package.json`: share links (`/stage-designer#look=<id>`), kept 90 days in the free Vercel Blob store `stage-designer-shares`. Videos are not shared, only a still.
- `stage-demo.json` + `img/stage-demo.jpg`: the Stage Designer demo (`/stage-designer#demo`), built by `tools/make-stage-demo.py`. It is never saved in the visitor's looks, so everyone always gets the newest one.
- Pictures still load from `website/img/` through jsDelivr, pinned to a commit (`@<sha>`): after changing a picture, push it, then point the links at the new commit.
- `website/index.html` is the old one-page site, kept for reference. Old `#section` links on the home page forward to the new pages.
