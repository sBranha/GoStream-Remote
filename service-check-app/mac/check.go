package main

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"os/exec"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// What Service Check knows and how it asks. It only ever asks. It never changes anything on a board. Same as ../Core.cs.
type item struct {
	Name, Group, Kind, Address string
	Port                       int
}
type kind struct {
	ID, Label string
	Port      int
	Fix       string
}
type result struct{ State, Text, Fix string } // State: good, bad or notset. Empty: still checking

const usual = "See if it's turned on, then check its network cable."

var kinds = []kind{
	{"wing", "WING", 2223, usual},
	{"x32", "X32 or M32", 10023, usual},
	{"gostream", "GoStream", 19010, usual},
	{"v8hd", "V-8HD app", 8723, "See if the computer the V-8HD is plugged into is on, and the V-8HD Controller app is open on it."},
	{"propresenter", "ProPresenter", 49170, "See if that computer is on and ProPresenter is open. Then look in ProPresenter's settings and make sure Network is on."},
	{"pickup", "Pickup Caller", 8744, "See if the check-in computer is on and Pickup Caller is open on it."},
	{"pc", "Computer", 0, "See if it's turned on and awake, then check its network cable or Wi-Fi."},
	{"ping", "Light board, camera or anything else", 0, usual},
	{"internet", "Internet", 0, "The boards can still work without it, but the stream can't. Check the internet box."},
}

func kindOf(id string) kind {
	for _, k := range kinds {
		if k.ID == id {
			return k
		}
	}
	return kindOf("ping")
}

var addrRe = regexp.MustCompile(`^[A-Za-z0-9]([A-Za-z0-9.\-]{0,250}[A-Za-z0-9])?$`)

const waitFor = 1500 * time.Millisecond // each try. Three tries.
var internetURL, internetHost = "http://www.msftconnecttest.com/connecttest.txt", "1.1.1.1"

func check(i item) result {
	k := kindOf(i.Kind)
	if k.ID != "internet" && !addrRe.MatchString(i.Address) {
		return result{"notset", "Not set up yet", ""}
	}
	port := i.Port
	if port <= 0 || port > 65535 {
		port = k.Port
	}
	good, other, ok := "Answering", false, false
	switch k.ID {
	case "wing":
		ok = udp(i.Address, port, osc("/?"), osc("/ch/1/name"))
	case "x32":
		ok = udp(i.Address, port, osc("/info"))
	case "gostream":
		ok = tcp(i.Address, port)
	case "v8hd":
		good = "App is answering"
		ok, other = web(i.Address, port, "/api/info", "v8hd-controller")
	case "pickup":
		good = "App is answering"
		ok, other = web(i.Address, port, "/", "Pickup Caller")
	case "propresenter":
		ok, other = web(i.Address, port, "/version", "api_version")
	case "pc":
		good = "On"
		if port > 0 {
			ok = tcp(i.Address, port)
		} else {
			ok = computer(i.Address)
		}
	case "internet":
		good, ok = "Working", internet()
	default:
		if port > 0 {
			ok = tcp(i.Address, port)
		} else {
			good, ok = "On the network", ping(i.Address)
		}
	}
	switch {
	case ok:
		return result{"good", good, ""}
	case other && k.ID == "propresenter":
		return result{"bad", "Something else answered", k.Fix}
	case other:
		return result{"bad", "Something else answered", "Something else has its address now. Check the address in Admin."}
	case k.ID == "internet":
		return result{"bad", "Not working", k.Fix}
	}
	return result{"bad", "Not answering", k.Fix}
}

// osc is a question with nothing to set in it, so it can't change anything on the board
func osc(a string) []byte {
	b := append([]byte(a), 0)
	for len(b)%4 != 0 {
		b = append(b, 0)
	}
	return append(b, ',', 0, 0, 0)
}
func at(host string, port int) string { return net.JoinHostPort(host, strconv.Itoa(port)) }
func udp(host string, port int, asks ...[]byte) bool {
	for n := 0; n < 3; n++ {
		c, err := net.DialTimeout("udp4", at(host, port), waitFor)
		if err != nil {
			time.Sleep(300 * time.Millisecond)
			continue
		}
		for _, a := range asks {
			c.Write(a)
		}
		c.SetReadDeadline(time.Now().Add(waitFor))
		b := make([]byte, 2048)
		m, err := c.Read(b)
		c.Close()
		if err == nil && m > 3 && b[0] == '/' {
			return true
		}
		if e, late := err.(net.Error); err != nil && !(late && e.Timeout()) {
			time.Sleep(300 * time.Millisecond)
		}
	}
	return false
}
func tcp(host string, port int) bool {
	for n := 0; n < 3; n++ {
		c, err := net.DialTimeout("tcp4", at(host, port), waitFor)
		if err == nil {
			c.Close()
			return true
		}
		time.Sleep(300 * time.Millisecond)
	}
	return false
}

// computer: Windows computers don't answer a ping unless somebody turned that on. So also knock on the doors most
// computers have. Even "go away" means it's on.
func computer(host string) bool {
	yes := make(chan bool, 8)
	go func() { yes <- ping(host) }()
	for _, p := range []int{445, 135, 5357, 7680, 3389, 22, 5900} {
		go func() {
			for n := 0; n < 2; n++ {
				c, err := net.DialTimeout("tcp4", at(host, p), waitFor)
				if err == nil {
					c.Close()
				}
				if err == nil || errors.Is(err, syscall.ECONNREFUSED) {
					yes <- true
					return
				}
				time.Sleep(200 * time.Millisecond)
			}
			yes <- false
		}()
	}
	for n := 0; n < 8; n++ {
		if <-yes {
			return true
		}
	}
	return false
}
func ping(host string) bool {
	a, p := []string{"-c", "1", "-W", "1500", host}, "/sbin/ping" // the Mac counts in thousandths
	if runtime.GOOS != "darwin" {
		a, p = []string{"-c", "1", "-W", "2", host}, "ping"
	}
	for n := 0; n < 3; n++ {
		c, stop := context.WithTimeout(context.Background(), 3*time.Second)
		err := exec.CommandContext(c, p, a...).Run()
		stop()
		if err == nil {
			return true
		}
		time.Sleep(300 * time.Millisecond)
	}
	return false
}

var plain = &http.Client{Timeout: 2 * waitFor, Transport: &http.Transport{Proxy: nil, DisableKeepAlives: true}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func get(u string) (string, bool) {
	r, err := plain.Get(u)
	if err != nil {
		return "", false
	}
	defer r.Body.Close()
	b, err := io.ReadAll(io.LimitReader(r.Body, 4096))
	return string(b), err == nil
}
func web(host string, port int, path, has string) (ok, other bool) {
	for n := 0; n < 2; n++ {
		if t, got := get("http://" + at(host, port) + path); got {
			return strings.Contains(t, has), !strings.Contains(t, has)
		}
		time.Sleep(300 * time.Millisecond)
	}
	return false, false
}
func internet() bool { // the first one also catches a sign-in page pretending to be the internet
	for n := 0; n < 2; n++ {
		if t, got := get(internetURL); got {
			return strings.HasPrefix(t, "Microsoft Connect Test")
		}
		time.Sleep(300 * time.Millisecond)
	}
	return tcp(internetHost, 443)
}

// ---- the words up top
func head(all []result) (h, sub string) {
	n, good := 0, 0
	for _, r := range all {
		if r.State != "notset" {
			n++
		}
		if r.State == "good" {
			good++
		}
	}
	switch bad := n - good; {
	case n == 0:
		return "Nothing to check yet", "Press Set it up, then add your boards or load a setup file."
	case bad == 0:
		h = "Everything is answering"
	case bad == 1:
		h = "1 thing needs a look"
	default:
		h = strconv.Itoa(bad) + " things need a look"
	}
	return h, strconv.Itoa(good) + " of " + strconv.Itoa(n) + " are answering. Checked at " + time.Now().Format("3:04 PM") + "."
}

// offNetwork: nothing local answers at all, so it's this computer, not six dead boards
func offNetwork(items []item, all []result) bool {
	n := 0
	for i, r := range all {
		if items[i].Kind == "internet" || r.State == "notset" {
			continue
		}
		if r.State != "bad" {
			return false
		}
		n++
	}
	return n > 1
}
