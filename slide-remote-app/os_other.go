//go:build !windows

package main

import (
	"context"
	"errors"
	"fmt"
	"html"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

func itoa(n int) string  { return strconv.Itoa(n) }
func detach(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{Setsid: true} }
func tell(m string) {
	fmt.Fprintln(os.Stderr, m)
	if runtime.GOOS == "darwin" {
		exec.Command("osascript", "-e", "display alert \"Slide Remote\" message "+strconv.Quote(m)).Run()
	}
}
func taskbar() (o [2]float64) { return } // only Windows has one that gets in the way
func tray(home string)        {}         // the icon by the clock is only on Windows
func trayOff()                {}

// stopOld ends the Slide Remote that's listening on this port, and nothing else
func stopOld(port int) {
	b, _ := exec.Command("lsof", "-nP", "-a", "-iTCP:"+itoa(port), "-sTCP:LISTEN", "-t").Output()
	for _, w := range strings.Fields(string(b)) {
		pid, err := strconv.Atoi(w)
		if err != nil || pid == os.Getpid() {
			continue
		}
		c, _ := exec.Command("ps", "-p", w, "-o", "command=").Output()
		if !strings.Contains(string(c), "Slide Remote --serve") && runtime.GOOS == "darwin" {
			continue
		}
		if p, err := os.FindProcess(pid); err == nil {
			p.Signal(syscall.SIGTERM)
		}
	}
}
func openWindow(u string) {
	if runtime.GOOS != "darwin" {
		return
	}
	if me, err := os.Executable(); err == nil { // its own window, from the same app
		app := filepath.Dir(filepath.Dir(filepath.Dir(me)))
		if _, err := os.Stat(filepath.Join(filepath.Dir(me), "Slide Remote Window")); err == nil && exec.Command("open", app).Run() == nil {
			return
		}
	}
	exec.Command("open", u).Run()
}

// runs starts the new program just long enough for it to say its version
func runs(bin string) bool {
	ctx, stop := context.WithTimeout(context.Background(), 40*time.Second)
	defer stop()
	b, err := exec.CommandContext(ctx, bin, "--version").Output()
	return err == nil && verRe.MatchString(strings.TrimSpace(string(b)))
}

// apply puts the new app where this one is, then starts it. If anything goes wrong the old one stays.
func apply(file string) error {
	me, err := os.Executable()
	if err != nil {
		return err
	}
	if me, err = filepath.EvalSymlinks(me); err != nil {
		return err
	}
	if runtime.GOOS != "darwin" { // only for the tests
		if err := os.Rename(file, me); err != nil {
			return err
		}
		return again(`sleep 1; exec "$0" "$@"`, append([]string{me}, os.Args[1:]...)...)
	}
	app := filepath.Dir(filepath.Dir(filepath.Dir(me)))
	if !strings.HasSuffix(app, ".app") || strings.Contains(app, "/AppTranslocation/") {
		return errors.New("Drag " + strings.TrimSuffix(filepath.Base(app), ".app") + " into the Applications folder and open it from there. Then it can update itself.")
	}
	tmp, err := os.MkdirTemp(filepath.Dir(app), ".update-") // same disk, so the swap is quick
	if err != nil {
		return errors.New("This Mac account isn't allowed to change that folder. Download the new one from techboothapps.com.")
	}
	defer os.RemoveAll(tmp)
	if exec.Command("/usr/bin/ditto", "-x", "-k", file, tmp).Run() != nil {
		return errors.New("The update wouldn't open.")
	}
	fresh := filepath.Join(tmp, filepath.Base(app))
	// The download already matched its fingerprint. Now see that it really runs on this Mac, before it takes over.
	// (An older Mac's codesign turns down apps signed on a newer one, even though they run fine.)
	if !runs(filepath.Join(fresh, "Contents", "MacOS", filepath.Base(me))) {
		return errors.New("The update wouldn't run on this Mac, so it was left alone.")
	}
	old := filepath.Join(tmp, "old.app")
	if err := os.Rename(app, old); err != nil {
		return errors.New("This Mac account isn't allowed to change that app. Download the new one from techboothapps.com.")
	}
	if err := os.Rename(fresh, app); err != nil {
		os.Rename(old, app)
		return err
	}
	return again(`sleep 1; exec "$0" "$@"`, append([]string{filepath.Join(app, "Contents", "MacOS", filepath.Base(me))}, os.Args[1:]...)...)
}
func again(how string, args ...string) error {
	c := exec.Command("/bin/sh", append([]string{"-c", how}, args...)...)
	detach(c)
	if err := c.Start(); err != nil {
		return err
	}
	go func() { time.Sleep(300 * time.Millisecond); os.Exit(0) }()
	return nil
}
func setStartup(on bool) error {
	if runtime.GOOS != "darwin" {
		return nil
	}
	h, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	f := filepath.Join(h, "Library", "LaunchAgents", "com.techboothapps.slideremote.plist")
	if !on {
		if err := os.Remove(f); err != nil && !os.IsNotExist(err) {
			return err
		}
		return nil
	}
	me, err := os.Executable()
	if err != nil {
		return err
	}
	os.MkdirAll(filepath.Dir(f), 0o755)
	return os.WriteFile(f, []byte(`<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>com.techboothapps.slideremote</string><key>ProgramArguments</key><array><string>`+html.EscapeString(me)+`</string><string>--serve</string></array><key>RunAtLoad</key><true/></dict></plist>`), 0o644)
}
