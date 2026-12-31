// Slide Remote: runs ProPresenter from this computer, and from any iPad, phone or computer on the same network.
//
// ProPresenter won't talk to a web page it didn't make, so this small program sits in between. It serves the page and
// passes along a short list of things (read the playlists and slides, send a slide, clear). Nothing else gets through.
package main

import (
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

const version = "0.2.6"

//go:embed ui
var uiFiles embed.FS

func dataDir() string {
	if d := os.Getenv("SLIDE_REMOTE_DIR"); d != "" {
		return d
	}
	d, err := os.UserConfigDir()
	if err != nil {
		d = os.TempDir()
	}
	return filepath.Join(d, "Slide Remote")
}

// alive says if a Slide Remote is already running on this computer
func alive(port int) bool {
	c := http.Client{Timeout: 700 * time.Millisecond, Transport: &http.Transport{Proxy: nil}}
	r, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/who", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b := make([]byte, 12)
	n, _ := r.Body.Read(b)
	return string(b[:n]) == "slide-remote"
}

// running says which version is already on, or "" if it doesn't say
func running(port int) string {
	c := http.Client{Timeout: 3 * time.Second, Transport: &http.Transport{Proxy: nil}}
	q, err := http.NewRequest("POST", fmt.Sprintf("http://127.0.0.1:%d/api", port), strings.NewReader(`{"op":"hello"}`))
	if err != nil {
		return ""
	}
	q.Header.Set("X-Slide-Remote", "1")
	r, err := c.Do(q)
	if err != nil {
		return ""
	}
	defer r.Body.Close()
	var h struct{ Version string }
	json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&h)
	return h.Version
}

func main() {
	serve := flag.Bool("serve", false, "run quietly, no window")
	port := flag.Int("port", 8755, "")
	pro := flag.String("pro", "", "use this ProPresenter address (testing)")
	say := flag.Bool("version", false, "say the version and stop")
	flag.Parse()
	if *say {
		fmt.Println(version)
		return
	}
	home := fmt.Sprintf("http://localhost:%d/", *port)
	if !*serve {
		// A different version is still on in the background: this one was just put in its place, so that one stops.
		if alive(*port) {
			if v := running(*port); v != "" && v != version {
				stopOld(*port)
				for i := 0; i < 50 && alive(*port); i++ {
					time.Sleep(100 * time.Millisecond)
				}
			}
		}
		if !alive(*port) {
			me, _ := os.Executable()
			c := exec.Command(me, "--serve", fmt.Sprintf("--port=%d", *port), "--pro="+*pro)
			detach(c)
			if err := c.Start(); err != nil {
				tell("Slide Remote couldn't start: " + err.Error())
				os.Exit(1)
			}
			ok := false
			for i := 0; i < 50 && !ok; i++ {
				time.Sleep(100 * time.Millisecond)
				ok = alive(*port)
			}
			if !ok {
				tell("Slide Remote couldn't start. Another program may be using its spot. Restart the computer and try again.")
				os.Exit(1)
			}
		}
		if os.Getenv("SLIDE_REMOTE_QUIET") == "" {
			openWindow(home)
		}
		return
	}
	ln, err := net.Listen("tcp", fmt.Sprintf(":%d", *port))
	if err != nil {
		os.Exit(1)
	}
	ui, _ := fs.Sub(uiFiles, "ui")
	s := newServer(openStore(filepath.Join(dataDir(), "settings.json")), ui, *port)
	s.force = *pro
	s.quit = func() { trayOff(); time.Sleep(200 * time.Millisecond); os.Exit(0) }
	s.startup = setStartup
	s.up = newUpdater("slide-remote", dataDir(), os.Getenv("SLIDE_REMOTE_FEED"))
	go s.keepUp()
	go tray(home)
	srv := &http.Server{Handler: s, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 90 * time.Second}
	if err := srv.Serve(ln); err != nil {
		os.Exit(1)
	}
}
