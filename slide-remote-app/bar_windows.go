package main

import (
	"syscall"
	"unsafe"
)

type rect struct{ L, T, R, B int32 }

var u32 = syscall.NewLazyDLL("user32.dll")
var findEx, winRect, winAt, rootOf, monOf, monInfo = u32.NewProc("FindWindowExW"), u32.NewProc("GetWindowRect"), u32.NewProc("WindowFromPoint"), u32.NewProc("GetAncestor"), u32.NewProc("MonitorFromWindow"), u32.NewProc("GetMonitorInfoW")

// taskbar says how much of the screen's height the taskbar is covering right now: on the main screen, and on another one.
// 0 when it's hidden, or when something is in front of it. A share of the height, so scaling doesn't matter.
func taskbar() [2]float64 {
	var o [2]float64
	for i, name := range []string{"Shell_TrayWnd", "Shell_SecondaryTrayWnd"} {
		n, _ := syscall.UTF16PtrFromString(name)
		var h uintptr
		for k := 0; k < 8; k++ {
			h, _, _ = findEx.Call(0, h, uintptr(unsafe.Pointer(n)), 0)
			if h == 0 {
				break
			}
			var r rect
			m := struct {
				Size      uint32
				All, Work rect
				Flags     uint32
			}{Size: 40}
			if ok, _, _ := winRect.Call(h, uintptr(unsafe.Pointer(&r))); ok == 0 {
				continue
			}
			mon, _, _ := monOf.Call(h, 2)
			if ok, _, _ := monInfo.Call(mon, uintptr(unsafe.Pointer(&m))); ok == 0 {
				continue
			}
			tall, wide, screen := r.B-r.T, r.R-r.L, m.All.B-m.All.T
			if wide <= tall || screen <= 0 || r.T < m.All.T+screen/2 { // only one along the bottom gets in the way
				continue
			}
			for _, part := range []int32{4, 20, 36} { // is it really what you'd see there?
				x, y := m.All.L+wide*part/40, m.All.B-tall/2
				at, _, _ := winAt.Call(uintptr(uint64(uint32(x)) | uint64(uint32(y))<<32))
				if top, _, _ := rootOf.Call(at, 2); at != 0 && top == h {
					o[i] = float64(tall) / float64(screen)
					break
				}
			}
		}
	}
	return o
}
