package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"regexp"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"
)

// What a remote may look at, and what it may do. Everything else in ProPresenter is out of reach.
const id = `[A-Za-z0-9-]{1,64}`

var reads = regexp.MustCompile(`^/v1/(playlists|playlist/active|playlist/` + id + `|libraries|library/` + id + `|presentation/slide_index|presentation/` + id + `|presentation/` + id + `/thumbnail/[0-9]{1,4}|media/` + id + `/thumbnail|status/slide|status/layers|clear/groups)$`)
var acts = regexp.MustCompile(`^/v1/(trigger/(next|previous)|presentation/` + id + `/[0-9]{1,4}/trigger|presentation/active/[0-9]{1,4}/trigger|playlist/` + id + `/[0-9]{1,4}/trigger|clear/layer/(slide|media|props|messages|announcements|audio|video_input)|clear/group/` + id + `/trigger)$`)

var vRe = regexp.MustCompile(`^[a-z0-9]{1,8}$`)

type answer struct {
	code int
	kind string
	body []byte
	at   time.Time
}
type call struct {
	done chan struct{}
	ans  answer
	err  error
}

type server struct {
	st      *store
	ui      fs.FS
	port    int
	force   string // testing
	quit    func()
	up      *updater
	seen    time.Time       // last time anybody had it open
	sent    time.Time       // last slide
	keys    map[string]bool // windows on this computer that typed the PIN while it's locked
	startup func(bool) error
	http    *http.Client

	mu     sync.Mutex
	admins map[string]time.Time
	wrong  map[string][]time.Time
	cache  map[string]answer
	going  map[string]*call
}

func newServer(st *store, ui fs.FS, port int) *server {
	t := &http.Transport{Proxy: nil, DialContext: (&net.Dialer{Timeout: 3 * time.Second}).DialContext, MaxIdleConnsPerHost: 8, MaxConnsPerHost: 12, IdleConnTimeout: 30 * time.Second}
	return &server{st: st, ui: ui, port: port, quit: func() {}, startup: func(bool) error { return nil },
		http:   &http.Client{Transport: t, Timeout: 6 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
		admins: map[string]time.Time{}, keys: map[string]bool{}, wrong: map[string][]time.Time{}, cache: map[string]answer{}, going: map[string]*call{}}
}

// pro is the ProPresenter computer this iPad or window picked. The first one if it hasn't.
func (s *server) pro(r *http.Request) string {
	if s.force != "" {
		return s.force
	}
	l, id := s.st.get().Screens, r.Header.Get("X-Screen")
	for _, x := range l {
		if x.ID == id {
			return x.Pro
		}
	}
	if len(l) == 0 { // nobody has set one up yet
		return ""
	}
	return l[0].Pro
}

// ask passes one question to ProPresenter
func (s *server) ask(ctx context.Context, where, p string, limit int64) (answer, error) {
	if !proRe.MatchString(where) {
		return answer{}, errors.New("no address")
	}
	q, err := http.NewRequestWithContext(ctx, "GET", "http://"+where+p, nil)
	if err != nil {
		return answer{}, err
	}
	r, err := s.http.Do(q)
	if err != nil {
		return answer{}, err
	}
	defer r.Body.Close()
	b, err := io.ReadAll(io.LimitReader(r.Body, limit))
	if err != nil {
		return answer{}, err
	}
	return answer{r.StatusCode, r.Header.Get("Content-Type"), b, time.Now()}, nil
}

// read shares one answer between everybody who asks at about the same time, so ten iPads are no more work than one
func (s *server) read(where, p string, fresh time.Duration) (answer, error) {
	k := where + p
	if i := strings.Index(p, "&v="); i > 0 { // only so new words get a new picture
		p = p[:i]
	}
	s.mu.Lock()
	if a, ok := s.cache[k]; ok && time.Since(a.at) < fresh {
		s.mu.Unlock()
		return a, nil
	}
	if c, ok := s.going[k]; ok {
		s.mu.Unlock()
		<-c.done
		return c.ans, c.err
	}
	c := &call{done: make(chan struct{})}
	s.going[k] = c
	s.mu.Unlock()
	c.ans, c.err = s.ask(context.Background(), where, p, 12<<20)
	s.mu.Lock()
	delete(s.going, k)
	if c.err == nil && c.ans.code < 300 {
		if len(s.cache) > 1500 {
			s.cache = map[string]answer{}
		}
		s.cache[k] = c.ans
	}
	s.mu.Unlock()
	close(c.done)
	return c.ans, c.err
}

func (s *server) touch(sent bool) {
	s.mu.Lock()
	s.seen = time.Now()
	if sent {
		s.sent = s.seen
	}
	s.mu.Unlock()
}

func (s *server) forget() { // something was sent, so the next look has to be a new one
	s.mu.Lock()
	for k := range s.cache {
		if !strings.Contains(k, "/thumbnail") {
			delete(s.cache, k)
		}
	}
	s.mu.Unlock()
}

func local(r *http.Request) bool {
	h, _, _ := net.SplitHostPort(r.RemoteAddr)
	ip := net.ParseIP(h)
	return ip != nil && ip.IsLoopback()
}
func ipOf(r *http.Request) string { h, _, _ := net.SplitHostPort(r.RemoteAddr); return h }

func (s *server) signedIn(r *http.Request) bool {
	if local(r) {
		if !s.st.get().Lock {
			return true
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		return s.keys[r.Header.Get("X-Slide-Key")]
	}
	c, err := r.Cookie("slideremote")
	if err != nil || len(c.Value) != 64 {
		return false
	}
	h := sha(c.Value)
	for _, d := range s.st.get().Devices {
		if d == h {
			return true
		}
	}
	return false
}

// keepUp looks for a new version every few hours. It goes on when nobody has had Slide Remote open for ten minutes, or in
// the middle of the night if one was left open. Never while somebody is using it.
func (s *server) keepUp() {
	first, every, idle := 30*time.Second, 4*time.Hour, 10*time.Minute
	if d, err := time.ParseDuration(os.Getenv("SLIDE_REMOTE_IDLE")); err == nil { // tests can't wait that long
		first, every, idle = d, d, d
	}
	s.mu.Lock()
	s.seen = time.Now()
	s.mu.Unlock()
	next := time.Now().Add(first)
	for {
		time.Sleep(min(idle/4, 30*time.Second))
		if time.Now().After(next) {
			next = time.Now().Add(every)
			s.up.look()
		}
		if s.up.waiting() == "" {
			continue
		}
		s.mu.Lock()
		alone, quiet := time.Since(s.seen), time.Since(s.sent)
		s.mu.Unlock()
		h := time.Now().Hour()
		if alone >= idle || (quiet > 3*time.Hour && h >= 2 && h < 4) {
			s.up.install()
			time.Sleep(20 * time.Second) // it's on its way out. Still here means it didn't work: look again later
			next = time.Now().Add(every)
			s.up.drop()
		}
	}
}

func (s *server) newKey() string {
	k := random(32)
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.keys) > 50 {
		s.keys = map[string]bool{}
	}
	s.keys[k] = true
	return k
}

// five wrong PINs from one place, or forty from everywhere, and it waits a minute
func (s *server) tooMany(ip string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for k, max := range map[string]int{ip: 5, "*": 40} {
		var keep []time.Time
		for _, t := range s.wrong[k] {
			if time.Since(t) < time.Minute {
				keep = append(keep, t)
			}
		}
		if len(keep) == 0 {
			delete(s.wrong, k)
		} else {
			s.wrong[k] = keep
		}
		if len(keep) >= max {
			return true
		}
	}
	return false
}
func (s *server) miss(ip string) {
	s.mu.Lock()
	s.wrong[ip] = append(s.wrong[ip], time.Now())
	s.wrong["*"] = append(s.wrong["*"], time.Now())
	s.mu.Unlock()
}

var hostRe = regexp.MustCompile(`^(\d+\.\d+\.\d+\.\d+|localhost|[a-z0-9-]+(\.local|\.lan)?)$`)

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := strings.ToLower(r.Host)
	if i := strings.LastIndex(h, ":"); i > 0 {
		h = h[:i]
	}
	if !hostRe.MatchString(h) { // stops a website from reaching in under its own name
		http.Error(w, "no", 403)
		return
	}
	hd := w.Header()
	hd.Set("X-Content-Type-Options", "nosniff")
	hd.Set("X-Frame-Options", "DENY")
	hd.Set("Referrer-Policy", "no-referrer")
	hd.Set("Cache-Control", "no-store")
	hd.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'")
	p := r.URL.Path
	mine := r.Header.Get("X-Slide-Remote") == "1" // a page from somewhere else can't add this
	switch {
	case p == "/who":
		io.WriteString(w, "slide-remote")
	case p == "/api" && r.Method == "POST":
		if !mine {
			http.Error(w, "no", 403)
			return
		}
		s.api(w, r)
	case strings.HasPrefix(p, "/pro/") && r.Method == "GET":
		q := strings.TrimPrefix(p, "/pro")
		if !s.signedIn(r) {
			say(w, 401, "Type the PIN.")
			return
		}
		if !reads.MatchString(q) {
			say(w, 404, "Not something this can do.")
			return
		}
		s.touch(false)
		fresh := 200 * time.Millisecond
		if strings.HasPrefix(q, "/v1/media/") { // a video or picture right in the service
			fresh = 5 * time.Minute
			hd.Set("Cache-Control", "private, max-age=60")
		} else if strings.Contains(q, "/thumbnail/") {
			fresh = 5 * time.Minute
			if r.URL.Query().Has("r") { // the last one was only a gray icon: ask ProPresenter again
				fresh = 0
			}
			hd.Set("Cache-Control", "private, max-age=60")
			if r.URL.Query().Get("big") == "1" {
				q += "?quality=640"
			} else {
				q += "?quality=400"
			}
			if v := r.URL.Query().Get("v"); vRe.MatchString(v) {
				q += "&v=" + v
			}
		} else if !strings.Contains(q, "/status/") && !strings.Contains(q, "slide_index") && !strings.Contains(q, "current") {
			fresh = time.Second
		}
		a, err := s.read(s.pro(r), q, fresh)
		if err != nil {
			hd.Set("Cache-Control", "no-store")
			say(w, 502, why(err))
			return
		}
		s.pass(w, a)
	case strings.HasPrefix(p, "/do/") && r.Method == "POST":
		q := strings.TrimPrefix(p, "/do")
		if !mine {
			http.Error(w, "no", 403)
			return
		}
		if !s.signedIn(r) {
			say(w, 401, "Type the PIN.")
			return
		}
		if !acts.MatchString(q) {
			say(w, 404, "Not something this can do.")
			return
		}
		s.touch(true)
		a, err := s.ask(r.Context(), s.pro(r), q, 1<<20)
		s.forget()
		if err != nil {
			say(w, 502, why(err))
			return
		}
		s.pass(w, a)
	case r.Method == "GET":
		if p == "/" {
			p = "/index.html"
		}
		b, err := fs.ReadFile(s.ui, strings.TrimPrefix(path.Clean(p), "/"))
		if err != nil {
			http.Error(w, "Not here", 404)
			return
		}
		t := mime.TypeByExtension(path.Ext(p))
		if path.Ext(p) == ".js" { // some Windows computers have this one wrong
			t = "text/javascript; charset=utf-8"
		} else if path.Ext(p) == ".webmanifest" {
			t = "application/manifest+json"
		}
		hd.Set("Content-Type", t)
		w.Write(b)
	default:
		http.Error(w, "Not here", 404)
	}
}

func (s *server) pass(w http.ResponseWriter, a answer) {
	if a.code >= 300 {
		w.Header().Set("Cache-Control", "no-store")
		c := 502
		if a.code == 404 || a.code == 400 {
			c = 404
		}
		say(w, c, "ProPresenter said no to that one.")
		return
	}
	if len(a.body) == 0 {
		w.WriteHeader(204)
		return
	}
	if strings.HasPrefix(a.kind, "image/") {
		w.Header().Set("Content-Type", a.kind)
	} else {
		w.Header().Set("Content-Type", "application/json")
	}
	w.Write(a.body)
}
func why(err error) string {
	var ne net.Error
	switch {
	case err.Error() == "no address":
		return "The ProPresenter computer isn't set up yet. Open Settings."
	case strings.Contains(err.Error(), "refused"):
		return "That computer is on, but ProPresenter didn't answer. See if it's open, and that Network is on in its settings."
	case errors.As(err, &ne) && ne.Timeout():
		return "The ProPresenter computer isn't answering. See if it's on and on the network."
	}
	return "Can't reach the ProPresenter computer. See if it's on and on the network."
}
func say(w http.ResponseWriter, code int, m string) { out(w, code, map[string]any{"error": m}) }
func out(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func (s *server) addresses() []string {
	l := []string{}
	as, _ := net.InterfaceAddrs()
	for _, a := range as {
		if n, ok := a.(*net.IPNet); ok && n.IP.To4() != nil && !n.IP.IsLoopback() && !n.IP.IsLinkLocalUnicast() {
			l = append(l, "http://"+net.JoinHostPort(n.IP.String(), itoa(s.port)))
		}
	}
	return l
}

func (s *server) api(w http.ResponseWriter, r *http.Request) {
	var b struct {
		Op, Pin, Admin, Pro, ID, Name string
		Startup, Lock, Clears         *bool
		Screens                       []screen
	}
	if json.NewDecoder(io.LimitReader(r.Body, 8<<10)).Decode(&b) != nil {
		say(w, 400, "Try again.")
		return
	}
	here, ip, cur := local(r), ipOf(r), s.st.get()
	isAdmin := func() bool {
		s.mu.Lock()
		defer s.mu.Unlock()
		if t, ok := s.admins[b.Admin]; ok && time.Now().Before(t) {
			s.admins[b.Admin] = time.Now().Add(15 * time.Minute)
			return true
		}
		delete(s.admins, b.Admin)
		return false
	}
	let := func() string {
		t := random(32)
		s.mu.Lock()
		s.admins[t] = time.Now().Add(15 * time.Minute)
		s.mu.Unlock()
		return t
	}
	view := func(more map[string]any) {
		n := s.st.get()
		m := map[string]any{"ok": true, "screens": append([]screen{}, n.Screens...), "addresses": s.addresses(), "pin": n.Pin.set(), "devices": len(n.Devices), "startup": n.Startup, "lock": n.Lock, "clears": n.Clears, "here": here, "os": runtime.GOOS}
		for k, v := range more {
			m[k] = v
		}
		out(w, 200, m)
	}
	save := func(f func(*settings)) bool {
		if err := s.st.change(f); err != nil {
			say(w, 500, "It couldn't save that: "+err.Error())
			return false
		}
		return true
	}
	switch b.Op {
	case "hello":
		l := []map[string]string{} // names only. Addresses stay in Settings.
		if s.signedIn(r) {
			for _, x := range cur.Screens {
				l = append(l, map[string]string{"ID": x.ID, "Name": x.Name})
			}
		}
		out(w, 200, map[string]any{"screens": l, "ok": true, "in": s.signedIn(r), "here": here, "admin": cur.Admin.set(), "pin": cur.Pin.set(), "lock": here && cur.Lock, "clears": cur.Clears, "version": version})
		return
	case "bar": // is the taskbar on top of this window's bottom edge?
		var bar [2]float64
		if here {
			bar = taskbar()
		}
		out(w, 200, map[string]any{"ok": true, "bar": bar})
		return
	case "lockup": // this window is done
		if here {
			s.mu.Lock()
			delete(s.keys, r.Header.Get("X-Slide-Key"))
			s.mu.Unlock()
		}
		out(w, 200, map[string]any{"ok": true})
		return
	case "signin":
		if here && cur.Lock { // good until this window closes, never remembered
			if s.tooMany(ip) {
				say(w, 429, "Too many wrong tries. Wait a minute.")
				return
			}
			if !cur.Admin.is(b.Pin) && !cur.Pin.is(b.Pin) {
				s.miss(ip)
				say(w, 401, "That's not the PIN.")
				return
			}
			out(w, 200, map[string]any{"ok": true, "key": s.newKey()})
			return
		}
		if !cur.Pin.set() {
			say(w, 403, "iPads and phones aren't turned on yet. That's in Settings, on the computer Slide Remote is installed on.")
			return
		}
		if s.tooMany(ip) {
			say(w, 429, "Too many wrong tries. Wait a minute.")
			return
		}
		if !cur.Pin.is(b.Pin) {
			s.miss(ip)
			say(w, 401, "That's not the PIN.")
			return
		}
		k := random(32)
		if !save(func(n *settings) {
			n.Devices = append(n.Devices, sha(k))
			if len(n.Devices) > 200 {
				n.Devices = n.Devices[len(n.Devices)-200:]
			}
		}) {
			return
		}
		http.SetCookie(w, &http.Cookie{Name: "slideremote", Value: k, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: 400 * 86400})
		out(w, 200, map[string]any{"ok": true})
		return
	case "setadmin":
		if !here {
			say(w, 403, "Do this on the computer Slide Remote is installed on.")
			return
		}
		if cur.Admin.set() {
			say(w, 400, "There's already an Admin PIN.")
			return
		}
		if !pinRe.MatchString(b.Pin) {
			say(w, 400, "Use 4 to 8 numbers.")
			return
		}
		if save(func(n *settings) { n.Admin = hashPin(b.Pin) }) {
			view(map[string]any{"token": let()})
		}
		return
	case "unlock":
		if s.tooMany(ip) {
			say(w, 429, "Too many wrong tries. Wait a minute.")
			return
		}
		if !s.signedIn(r) || !cur.Admin.is(b.Pin) {
			s.miss(ip)
			say(w, 401, "That's not the Admin PIN.")
			return
		}
		view(map[string]any{"token": let()})
		return
	}
	if !isAdmin() {
		say(w, 403, "Settings locked itself. Type the Admin PIN again.")
		return
	}
	switch b.Op {
	case "leave": // Settings was closed
		s.mu.Lock()
		delete(s.admins, b.Admin)
		s.mu.Unlock()
		out(w, 200, map[string]any{"ok": true})
	case "view":
		view(map[string]any{"ready": s.up.waiting()})
	case "droppro":
		if len(cur.Screens) < 2 {
			say(w, 400, "Keep at least one.")
			return
		}
		if save(func(n *settings) {
			n.Screens = slices.DeleteFunc(n.Screens, func(x screen) bool { return x.ID == b.ID })
		}) {
			view(nil)
		}
	case "savepro":
		name := strings.TrimSpace(b.Name)
		if name == "" || len(name) > 60 {
			say(w, 400, "Give it a name, like Center screen.")
			return
		}
		where := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(b.Pro), "http://"), "/")
		if u, err := url.Parse("http://" + where); err != nil || u.Port() == "" || !proRe.MatchString(where) {
			say(w, 400, "Type the address and the port, like 192.168.1.50:1025. Both are in ProPresenter under Settings, Network.")
			return
		}
		note := ""
		a, err := s.ask(r.Context(), where, "/version", 1<<16)
		if err != nil {
			note = why(err)
		} else if !strings.Contains(string(a.body), "api_version") {
			note = "Something answered, but it isn't ProPresenter. Check the port."
		}
		id := b.ID
		if !save(func(n *settings) {
			for i := range n.Screens {
				if n.Screens[i].ID == id {
					n.Screens[i].Name, n.Screens[i].Pro = name, where
					return
				}
			}
			id = random(4)
			n.Screens = append(n.Screens, screen{id, name, where})
		}) {
			return
		}
		s.forget()
		view(map[string]any{"works": note == "", "note": note, "tried": id})
	case "loadsetup": // from a setup file somebody saved. It never has a PIN in it.
		l := []screen{}
		for _, x := range b.Screens {
			x.Name, x.Pro = strings.TrimSpace(x.Name), strings.TrimSpace(x.Pro)
			if x.Name == "" || len(x.Name) > 60 || !proRe.MatchString(x.Pro) {
				l = nil
				break
			}
			l = append(l, screen{random(4), x.Name, x.Pro})
		}
		if len(l) == 0 || len(l) > 30 {
			say(w, 400, "That isn't a Slide Remote setup file.")
			return
		}
		if save(func(n *settings) { n.Screens = l }) {
			s.forget()
			view(map[string]any{"loaded": len(l)})
		}
	case "setpin": // a new one signs every iPad and phone out
		if b.Pin != "" && !pinRe.MatchString(b.Pin) {
			say(w, 400, "Use 4 to 8 numbers.")
			return
		}
		if b.Pin != "" && cur.Admin.is(b.Pin) {
			say(w, 400, "Make it different from the Admin PIN.")
			return
		}
		if save(func(n *settings) {
			n.Devices = nil
			n.Pin = hashed{}
			if b.Pin != "" {
				n.Pin = hashPin(b.Pin)
			}
		}) {
			view(nil)
		}
	case "newadmin":
		if !pinRe.MatchString(b.Pin) {
			say(w, 400, "Use 4 to 8 numbers.")
			return
		}
		if cur.Pin.is(b.Pin) {
			say(w, 400, "Make it different from the iPad and phone PIN.")
			return
		}
		if save(func(n *settings) { n.Admin = hashPin(b.Pin) }) {
			view(nil)
		}
	case "clears":
		if b.Clears != nil && save(func(n *settings) { n.Clears = *b.Clears }) {
			view(nil)
		}
	case "startup":
		if !here || b.Startup == nil {
			say(w, 403, "Do this on the computer Slide Remote is installed on.")
			return
		}
		if err := s.startup(*b.Startup); err != nil {
			say(w, 500, "The computer didn't allow that.")
			return
		}
		if save(func(n *settings) { n.Startup = *b.Startup }) {
			view(nil)
		}
	case "lock":
		if !here || b.Lock == nil {
			say(w, 403, "Do this on the computer Slide Remote is installed on.")
			return
		}
		if save(func(n *settings) { n.Lock = *b.Lock }) {
			s.mu.Lock()
			s.keys = map[string]bool{} // any other window here locks now
			s.mu.Unlock()
			view(map[string]any{"key": s.newKey()})
		}
	case "update": // look now, and put it on now
		if err := s.up.look(); err != nil {
			say(w, 502, err.Error())
			return
		}
		v := s.up.waiting()
		if v == "" {
			view(map[string]any{"latest": true})
			return
		}
		if err := s.up.install(); err != nil {
			say(w, 500, err.Error())
			return
		}
		out(w, 200, map[string]any{"ok": true, "going": v})
	case "quit":
		if !here {
			say(w, 403, "Do this on the computer Slide Remote is installed on.")
			return
		}
		out(w, 200, map[string]any{"ok": true})
		go s.quit()
	default:
		say(w, 404, "Try again.")
	}
}
