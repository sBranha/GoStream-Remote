package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// The program looks on techboothapps.com for a newer version of itself, gets it ready, and waits for a time when nobody
// is using it. A download has to match the fingerprint the page gives, or it's thrown away.
type updater struct {
	one, mu     sync.Mutex // one: only one look at a time. mu: the words below
	app, dir    string
	feed, files string // where it reads what the newest one is, and where the files are
	ready, file string // the version that's waiting, and where it is
	http        *http.Client
}

var verRe = regexp.MustCompile(`^\d{1,4}(\.\d{1,4}){1,3}$`)
var atRe = regexp.MustCompile(`^[A-Za-z0-9.-]{1,80}$`)

func newUpdater(app, dir, over string) *updater {
	u := &updater{app: app, dir: filepath.Join(dir, "update"), feed: "https://techboothapps.com/updates/", files: "https://techboothapps.com/get/gostream/" + app + "-v@/"}
	if over != "" { // the tests bring their own page
		u.feed, u.files = over, over
	}
	u.http = &http.Client{Timeout: 3 * time.Minute, CheckRedirect: func(q *http.Request, l []*http.Request) error {
		if q.URL.Scheme != "https" || len(l) > 5 { // the site sends downloads on to GitHub
			return http.ErrUseLastResponse
		}
		return nil
	}}
	return u
}

func newer(a, b string) bool {
	x, y := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < len(x) || i < len(y); i++ {
		var m, n int
		if i < len(x) {
			m, _ = strconv.Atoi(x[i])
		}
		if i < len(y) {
			n, _ = strconv.Atoi(y[i])
		}
		if m != n {
			return m > n
		}
	}
	return false
}

func platform() string {
	switch {
	case runtime.GOOS == "windows":
		return "win"
	case runtime.GOOS == "darwin" && runtime.GOARCH == "arm64":
		return "mac"
	case runtime.GOOS == "darwin":
		return "intel"
	}
	return runtime.GOOS
}

func (u *updater) get(at string, limit int64) ([]byte, error) {
	r, err := u.http.Get(at)
	if err != nil {
		return nil, errors.New("Couldn't reach techboothapps.com. See if the internet is working.")
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, errors.New("The update page didn't answer right. Try again later.")
	}
	return io.ReadAll(io.LimitReader(r.Body, limit))
}

// look finds a newer version and has it ready on this computer. One at a time.
func (u *updater) look() error {
	u.one.Lock()
	defer u.one.Unlock()
	return u.find()
}
func (u *updater) find() error {
	b, err := u.get(u.feed+u.app+".json", 1<<16)
	if err != nil {
		return err
	}
	var l struct {
		Version string
		Files   map[string]struct{ At, Sha256, Ext string }
	}
	if json.Unmarshal(b, &l) != nil || !verRe.MatchString(l.Version) {
		return errors.New("The update page didn't answer right. Try again later.")
	}
	f, ok := l.Files[platform()]
	if !ok || !newer(l.Version, version) {
		u.set("", "")
		os.RemoveAll(u.dir) // what's left from the last one
		return nil
	}
	if u.waiting() == l.Version {
		if _, err := os.Stat(u.file); err == nil {
			return nil
		}
	}
	if !atRe.MatchString(f.At) || (f.Ext != ".exe" && f.Ext != ".zip" && f.Ext != ".bin") {
		return errors.New("The update page didn't answer right. Try again later.")
	}
	if b, err = u.get(strings.Replace(u.files, "@", l.Version, 1)+f.At, 60<<20); err != nil {
		return err
	}
	h := sha256.Sum256(b)
	if hex.EncodeToString(h[:]) != f.Sha256 {
		return errors.New("The update didn't come through right, so it was thrown away. Try again later.")
	}
	os.RemoveAll(u.dir)
	if err := os.MkdirAll(u.dir, 0o700); err != nil {
		return err
	}
	file := filepath.Join(u.dir, u.app+"-"+l.Version+f.Ext)
	if err := os.WriteFile(file, b, 0o700); err != nil {
		return err
	}
	u.set(l.Version, file)
	return nil
}

func (u *updater) waiting() string { u.mu.Lock(); defer u.mu.Unlock(); return u.ready }

// put it on. This program ends and the new one starts in its place.
func (u *updater) install() error {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.file == "" {
		return errors.New("There's nothing to put on.")
	}
	return apply(u.file)
}

// drop forgets a version that wouldn't go on, until the next look
func (u *updater) drop()           { u.set("", "") }
func (u *updater) set(v, f string) { u.mu.Lock(); u.ready, u.file = v, f; u.mu.Unlock() }
