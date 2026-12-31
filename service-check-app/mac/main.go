package main

import (
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const version = "1.2.0"

//go:embed ui
var uiFiles embed.FS

func dataDir() string {
	if d := os.Getenv("SERVICE_CHECK_DIR"); d != "" {
		return d
	}
	d, err := os.UserConfigDir()
	if err != nil {
		d = os.TempDir()
	}
	return filepath.Join(d, "Service Check")
}

func alive(port int) bool {
	c := http.Client{Timeout: time.Second}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/who", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 100))
	return string(b) == "service-check"
}

// older says if a different version is still running in the background
func older(port int) bool {
	c := http.Client{Timeout: time.Second}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/who", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 100))
	return string(b) == "service-check" && r.Header.Get("X-Version") != version
}

func main() {
	serve := flag.Bool("serve", false, "run quietly, no window")
	port := flag.Int("port", 8757, "")
	say := flag.Bool("version", false, "say the version and stop")
	flag.Parse()
	if *say {
		fmt.Println(version)
		return
	}
	if !*serve {
		if older(*port) { // this one was just put in its place, so that one stops
			stopOld(*port)
			for i := 0; i < 50 && alive(*port); i++ {
				time.Sleep(100 * time.Millisecond)
			}
		}
		if !alive(*port) {
			me, _ := os.Executable()
			c := exec.Command(me, "--serve", fmt.Sprintf("--port=%d", *port))
			detach(c)
			if err := c.Start(); err != nil {
				tell("Service Check couldn't start: " + err.Error())
				os.Exit(1)
			}
			ok := false
			for i := 0; i < 50 && !ok; i++ {
				time.Sleep(100 * time.Millisecond)
				ok = alive(*port)
			}
			if !ok {
				tell("Service Check couldn't start. Another program may be using its spot. Restart the computer and try again.")
				os.Exit(1)
			}
		}
		if os.Getenv("SERVICE_CHECK_QUIET") == "" {
			openWindow(fmt.Sprintf("http://localhost:%d/", *port))
		}
		return
	}
	ln, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", *port)) // this computer only
	if err != nil {
		os.Exit(1)
	}
	if u := os.Getenv("SERVICE_CHECK_INTERNET"); u != "" { // tests
		internetURL = u
	}
	s := &server{set: load(filepath.Join(dataDir(), "settings.json")), up: newUpdater("service-check", dataDir(), os.Getenv("SERVICE_CHECK_FEED")), beat: time.Now()}
	go s.up.look()
	go s.closing()
	(&http.Server{Handler: s, ReadHeaderTimeout: 10 * time.Second}).Serve(ln)
}

type server struct {
	mu        sync.Mutex
	set       *settings
	up        *updater
	run       int
	busy      bool
	results   []result
	hd, sub   string
	off       bool
	wrong     int
	waitUntil time.Time
	beat      time.Time // the window says it's still open
	bye       bool
	open      int // windows that are open right now
}

// closing ends the program a little after its window is gone, and puts a waiting update on then
func (s *server) closing() {
	for {
		time.Sleep(time.Second)
		s.mu.Lock()
		gone := time.Since(s.beat)
		bye, open := s.bye, s.open
		s.mu.Unlock()
		if open == 0 && ((bye && gone > 4*time.Second) || gone > 3*time.Minute) {
			if s.up.waiting() != "" {
				s.up.install(false)
			}
			os.Exit(0)
		}
	}
}

// check everything at once. A newer check, or a change to the list, makes this one not count. Call with mu held.
func (s *server) goCheck() {
	s.run++
	me, items := s.run, append([]item(nil), s.set.Items...)
	s.busy, s.results = true, make([]result, len(items))
	mine := s.results
	go func() {
		var wg sync.WaitGroup
		for n, i := range items {
			wg.Add(1)
			go func() {
				defer wg.Done()
				r := check(i)
				s.mu.Lock()
				mine[n] = r
				s.mu.Unlock()
			}()
		}
		wg.Wait()
		s.mu.Lock()
		defer s.mu.Unlock()
		if me == s.run {
			s.busy = false
			s.hd, s.sub = head(mine)
			s.off = offNetwork(items, mine)
		}
	}()
}

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h, _, _ := strings.Cut(r.Host, ":")
	if h != "localhost" && h != "127.0.0.1" { // stops a website from reaching in under its own name
		http.Error(w, "no", 403)
		return
	}
	hd := w.Header()
	hd.Set("Cache-Control", "no-store")
	hd.Set("X-Content-Type-Options", "nosniff")
	hd.Set("X-Frame-Options", "DENY")
	hd.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
	p := r.URL.Path
	switch {
	case p == "/who":
		w.Header().Set("X-Version", version)
		io.WriteString(w, "service-check")
	case p == "/open" && r.Method == "GET": // stays connected as long as the window is there
		hd.Set("Content-Type", "text/event-stream")
		io.WriteString(w, ": hi\n\n")
		http.NewResponseController(w).Flush()
		s.mu.Lock()
		s.open++
		s.bye = false
		s.mu.Unlock()
		<-r.Context().Done()
		s.mu.Lock()
		s.open--
		s.bye, s.beat = true, time.Now()
		s.mu.Unlock()
	case p == "/bye" && r.Method == "POST" && r.Header.Get("Sec-Fetch-Site") != "cross-site":
		s.mu.Lock()
		s.bye, s.beat = true, time.Now()
		s.mu.Unlock()
	case p == "/api" && r.Method == "POST" && r.Header.Get("X-Service-Check") == "1": // a page from somewhere else can't add this
		s.api(w, r)
	case r.Method == "GET":
		if p == "/" {
			p = "/index.html"
		}
		b, err := fs.ReadFile(uiFiles, "ui"+path.Clean(p))
		if err != nil {
			http.Error(w, "Not here", 404)
			return
		}
		t := mime.TypeByExtension(path.Ext(p))
		if path.Ext(p) == ".js" {
			t = "text/javascript; charset=utf-8"
		}
		hd.Set("Content-Type", t)
		w.Write(b)
	default:
		http.Error(w, "no", 403)
	}
}

func (s *server) api(w http.ResponseWriter, r *http.Request) {
	var b struct {
		Op, Pin string
		N, By   int
		Item    item
		Items   []item
		Add     bool
		Under   bool
	}
	send := func(code int, v any) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(code)
		json.NewEncoder(w).Encode(v)
	}
	no := func(m string) { send(400, map[string]any{"error": m}) }
	if json.NewDecoder(io.LimitReader(r.Body, 256<<10)).Decode(&b) != nil {
		no("Try again.")
		return
	}
	if b.Op == "look" || b.Op == "update" { // these wait on the internet, so nothing else waits on them
		s.mu.Lock()
		in := s.set.StayIn
		s.beat = time.Now()
		s.mu.Unlock()
		if !in {
			no("Log in to Admin first.")
			return
		}
		if err := s.up.look(); err != nil {
			no(err.Error())
			return
		}
		v := s.up.waiting()
		if b.Op == "update" && v != "" {
			if err := s.up.install(true); err != nil {
				no(err.Error())
				return
			}
		}
		send(200, map[string]any{"ready": v})
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.beat = time.Now()
	set := s.set
	save := func() bool {
		if err := set.save(); err != nil {
			no("That didn't save: " + err.Error())
			return false
		}
		return true
	}
	admin := func() {
		send(200, map[string]any{"items": append([]item{}, set.Items...), "kinds": kinds, "version": version, "ready": s.up.waiting()})
	}
	fresh := func() { s.run++; s.busy, s.results = false, nil } // the list changed, so the old answers are no good
	switch b.Op {
	case "home": // names and answers. Never an address.
		if b.N == 1 || (!s.busy && len(s.results) != len(set.Items)) {
			s.goCheck()
		}
		l := []map[string]string{}
		for n, i := range set.Items {
			q := s.results
			var x result
			if n < len(q) {
				x = q[n]
			}
			l = append(l, map[string]string{"name": i.Name, "group": i.Group, "state": x.State, "text": x.Text, "fix": x.Fix})
		}
		send(200, map[string]any{"busy": s.busy, "head": s.hd, "sub": s.sub, "off": s.off, "items": l, "pin": set.Pin != "", "in": set.StayIn, "version": version})
		return
	case "login":
		if time.Now().Before(s.waitUntil) {
			no("Too many tries. Wait 30 seconds.")
			return
		}
		if !set.isPin(b.Pin) {
			if s.wrong++; s.wrong >= 5 {
				s.wrong, s.waitUntil = 0, time.Now().Add(30*time.Second)
			}
			no("That's not the PIN.")
			return
		}
		s.wrong, set.StayIn = 0, true
		if save() {
			admin()
		}
		return
	case "setpin":
		if set.Pin != "" && !set.StayIn {
			no("There's already a PIN.")
			return
		}
		if !pinRe.MatchString(b.Pin) {
			no("Use 4 to 8 numbers.")
			return
		}
		set.setPin(b.Pin)
		set.StayIn = true
		if save() {
			admin()
		}
		return
	}
	if !set.StayIn {
		no("Log in to Admin first.")
		return
	}
	in := b.N >= 0 && b.N < len(set.Items)
	switch b.Op {
	case "admin":
		admin()
	case "logout":
		set.StayIn = false
		if save() {
			send(200, map[string]any{"ok": true})
		}
	case "save":
		i := b.Item
		i.Name, i.Group, i.Address = strings.TrimSpace(i.Name), strings.TrimSpace(i.Group), strings.TrimSpace(i.Address)
		if i.Kind == "" {
			no("Pick what it is first.")
			return
		}
		i.Kind = kindOf(i.Kind).ID
		switch net := i.Kind != "internet"; {
		case i.Name == "":
			no("Give it a name.")
			return
		case i.Group == "":
			no("Say which list it goes in, like Sound.")
			return
		case len(i.Name) > 120 || len(i.Group) > 120:
			no("That's too long.")
			return
		case net && !addrRe.MatchString(i.Address):
			no("That address doesn't look right. It should look like 192.168.1.50.")
			return
		case net && (i.Port < 0 || i.Port > 65535):
			no("The port should be a number.")
			return
		case !net:
			i.Address, i.Port = "", 0
		case i.Port == 0:
			i.Port = kindOf(i.Kind).Port
		}
		if b.Add {
			set.Items = append(set.Items, i)
		} else if in {
			set.Items[b.N] = i
		}
		fresh()
		if save() {
			admin()
		}
	case "remove":
		if in {
			set.Items = append(append([]item(nil), set.Items[:b.N]...), set.Items[b.N+1:]...)
		}
		fresh()
		if save() {
			admin()
		}
	case "move": // dragged to a new spot, maybe in another list
		if in && b.By >= 0 && b.By < len(set.Items) && b.By != b.N {
			x, to := set.Items[b.N], b.By
			x.Group = set.Items[to].Group
			l := append(append([]item(nil), set.Items[:b.N]...), set.Items[b.N+1:]...)
			if to > b.N {
				to--
			}
			if b.Under {
				to++
			}
			set.Items = append(l[:to:to], append([]item{x}, l[to:]...)...)
		}
		fresh()
		if save() {
			admin()
		}
	case "loadsetup": // from a setup file somebody saved. It never has a PIN in it.
		ok := len(b.Items) > 0 && len(b.Items) <= 200
		for n := range b.Items {
			i := &b.Items[n]
			i.Name, i.Group, i.Address, i.Kind = strings.TrimSpace(i.Name), strings.TrimSpace(i.Group), strings.TrimSpace(i.Address), kindOf(i.Kind).ID
			ok = ok && i.Name != "" && len(i.Name) <= 120 && i.Group != "" && len(i.Group) <= 120 && (i.Address == "" || addrRe.MatchString(i.Address)) && i.Port >= 0 && i.Port <= 65535
		}
		if !ok {
			no("That isn't a Service Check setup file.")
			return
		}
		set.Items = b.Items
		fresh()
		if save() {
			admin()
		}
	case "swap":
		if in && b.By >= 0 && b.By < len(set.Items) {
			set.Items[b.N], set.Items[b.By] = set.Items[b.By], set.Items[b.N]
		}
		fresh()
		if save() {
			admin()
		}
	default:
		no("Try again.")
	}
}
