package main

import (
	"runtime"
	"syscall"
	"unsafe"
)

// The little icon by the clock. A click opens Slide Remote, or brings it to the front if it's open somewhere behind.

const trayMsg = 0x8000 + 1

type trayIcon struct {
	Size             uint32
	Wnd              uintptr
	ID, Flags, Msg   uint32
	Icon             uintptr
	Tip              [128]uint16
	State, StateMask uint32
	Info             [256]uint16
	Version          uint32
	InfoTitle        [64]uint16
	InfoFlags        uint32
	GUID             [16]byte
	Balloon          uintptr
}

var trayNow trayIcon
var shellIcon = syscall.NewLazyDLL("shell32.dll").NewProc("Shell_NotifyIconW")
var setText, setTimer, killTimer, defProc = u32.NewProc("SetWindowTextW"), u32.NewProc("SetTimer"), u32.NewProc("KillTimer"), u32.NewProc("DefWindowProcW")

func w16(s string) uintptr { p, _ := syscall.UTF16PtrFromString(s); return uintptr(unsafe.Pointer(p)) }

// show puts the icon up. Right after signing in, Windows may not be ready for it yet, so it tries again.
func (t *trayIcon) show() {
	if ok, _, _ := shellIcon.Call(0, uintptr(unsafe.Pointer(t))); ok != 0 {
		killTimer.Call(t.Wnd, 1)
		setText.Call(t.Wnd, w16("on"))
		return
	}
	setTimer.Call(t.Wnd, 1, 3000, 0)
}
func trayOff() {
	if trayNow.Wnd != 0 {
		shellIcon.Call(2, uintptr(unsafe.Pointer(&trayNow)))
	}
}

func bringUp(home string) {
	if h, _, _ := findEx.Call(0, 0, w16("Chrome_WidgetWin_1"), w16("Slide Remote")); h != 0 {
		if small, _, _ := u32.NewProc("IsIconic").Call(h); small != 0 {
			u32.NewProc("ShowWindow").Call(h, 9)
		}
		u32.NewProc("SetForegroundWindow").Call(h)
		return
	}
	openWindow(home)
}

func tray(home string) {
	runtime.LockOSThread() // a window belongs to the thread that made it
	inst, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GetModuleHandleW").Call(0)
	back, _, _ := u32.NewProc("RegisterWindowMessageW").Call(w16("TaskbarCreated"))
	proc := syscall.NewCallback(func(h, m, w, l uintptr) uintptr {
		switch {
		case m == trayMsg:
			if e := l & 0xffff; e == 0x0202 || e == 0x0205 { // either button, let go
				go bringUp(home)
			}
			return 0
		case m == back || m == 0x0113: // the taskbar started over, or it wasn't ready before
			trayNow.show()
			return 0
		}
		r, _, _ := defProc.Call(h, m, w, l)
		return r
	})
	c := struct {
		Size, Style               uint32
		Proc                      uintptr
		ClsExtra, WndExtra        int32
		Inst, Icon, Cursor, Brush uintptr
		Menu, Class               uintptr
		Small                     uintptr
	}{Proc: proc, Inst: inst, Class: w16("SlideRemoteTray")}
	c.Size = uint32(unsafe.Sizeof(c))
	u32.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&c)))
	h, _, _ := u32.NewProc("CreateWindowExW").Call(0, w16("SlideRemoteTray"), w16("off"), 0, 0, 0, 0, 0, 0, 0, inst, 0)
	if h == 0 {
		return
	}
	metric := u32.NewProc("GetSystemMetrics")
	cx, _, _ := metric.Call(49)
	cy, _, _ := metric.Call(50)
	icon, _, _ := u32.NewProc("LoadImageW").Call(inst, w16("APP"), 1, cx, cy, 0)
	trayNow = trayIcon{Wnd: h, ID: 1, Flags: 1 | 2 | 4, Msg: trayMsg, Icon: icon}
	trayNow.Size = uint32(unsafe.Sizeof(trayNow))
	tip, _ := syscall.UTF16FromString("Slide Remote")
	copy(trayNow.Tip[:], tip)
	trayNow.show()
	var m struct {
		Wnd        uintptr
		Msg        uint32
		W, L       uintptr
		Time       uint32
		X, Y, More int32
	}
	get, send := u32.NewProc("GetMessageW"), u32.NewProc("DispatchMessageW")
	for {
		if r, _, _ := get.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0); int32(r) <= 0 {
			return
		}
		send.Call(uintptr(unsafe.Pointer(&m)))
	}
}
