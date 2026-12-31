// Slide Remote: runs ProPresenter from this computer, and from any iPad, phone or computer on the same network.
//
// ProPresenter won't talk to a web page it didn't make, so this small program sits in between. It serves the page and
// passes along a short list of things (read the playlists and slides, send a slide, clear). Nothing else gets through.
package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

const version = "0.2.3"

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

func main() {
	serve := flag.Bool("serve", false, "run quietly, no window")
	port := flag.Int("port", 8755, "")
	pro := flag.String("pro", "", "use this ProPresenter address (testing)")
	flag.Parse()
	home := fmt.Sprintf("http://localhost:%d/", *port)
	if !*serve {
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
