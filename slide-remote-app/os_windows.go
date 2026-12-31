package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"
	"unsafe"
)

func itoa(n int) string { return strconv.Itoa(n) }
// stopOld ends any other Slide Remote on this computer. The installer does this too.
func stopOld(port int) {
	c := exec.Command("taskkill", "/F", "/IM", "Slide Remote.exe", "/FI", "PID ne "+itoa(os.Getpid()))
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	c.Run()
}
func detach(c *exec.Cmd) {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x00000008 | 0x00000200} // on its own, no console
}
func tell(m string) {
	t, _ := syscall.UTF16PtrFromString(m)
	h, _ := syscall.UTF16PtrFromString("Slide Remote")
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(h)), 0x30)
}

// openWindow uses Chrome without the address bar, so it looks like a program. No Chrome: the usual browser.
func openWindow(u string) {
	for _, d := range []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LocalAppData")} {
		f := filepath.Join(d, "Google", "Chrome", "Application", "chrome.exe")
		if _, err := os.Stat(f); d != "" && err == nil {
			if exec.Command(f, "--app="+u).Start() == nil {
				return
			}
		}
	}
	exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
}

// apply runs the new installer with nothing on the screen. It stops this program, then starts the new one.
func apply(file string) error {
	c := exec.Command(file, "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/RELAUNCH=1")
	detach(c)
	if err := c.Start(); err != nil {
		return err
	}
	trayOff() // or an old one is left behind by the clock
	return nil
}

func setStartup(on bool) error {
	key := `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`
	var c *exec.Cmd
	if on {
		me, err := os.Executable()
		if err != nil {
			return err
		}
		c = exec.Command("reg", "add", key, "/v", "Slide Remote", "/t", "REG_SZ", "/d", `"`+me+`" --serve`, "/f")
	} else {
		if q := exec.Command("reg", "query", key, "/v", "Slide Remote"); func() bool { q.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}; return q.Run() != nil }() {
			return nil
		}
		c = exec.Command("reg", "delete", key, "/v", "Slide Remote", "/f")
	}
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return c.Run()
}
