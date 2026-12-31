package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"sync"
)

type hashed struct{ Salt, Hash string }

// screen is one ProPresenter computer, like the center screen or the side screens
type screen struct{ ID, Name, Pro string }

// settings is one small file. PINs and devices are kept as hashes only.
type settings struct {
	Pro     string   `json:",omitempty"` // before 0.1.3 there was only one
	Screens []screen // address:port of each ProPresenter computer
	Admin   hashed   // opens Settings
	Pin     hashed   // lets an iPad or phone in, once
	Devices []string // the ones that typed it
	Startup bool
	Clears  bool `json:",omitempty"` // use the clear buttons made in ProPresenter
	Lock    bool // the computer it's installed on needs a PIN too
}

type store struct {
	mu   sync.Mutex
	file string
	s    settings
}

func random(n int) string { b := make([]byte, n); rand.Read(b); return hex.EncodeToString(b) }
func sha(t string) string { h := sha256.Sum256([]byte(t)); return hex.EncodeToString(h[:]) }

// stretch is PBKDF2 with SHA-256, one block. Written out because the Go that still works on macOS 10.15 doesn't come with it.
func stretch(pin, salt string) []byte {
	m := hmac.New(sha256.New, []byte(pin))
	m.Write([]byte(salt + "\x00\x00\x00\x01"))
	u := m.Sum(nil)
	k := append([]byte(nil), u...)
	for i := 1; i < 120000; i++ {
		m.Reset()
		m.Write(u)
		u = m.Sum(u[:0])
		for j := range k {
			k[j] ^= u[j]
		}
	}
	return k
}

func hashPin(pin string) hashed {
	salt := random(16)
	k := stretch(pin, salt)
	return hashed{salt, hex.EncodeToString(k)}
}
func (h hashed) set() bool { return h.Hash != "" }
func (h hashed) is(pin string) bool {
	if !h.set() {
		return false
	}
	k := stretch(pin, h.Salt)
	return subtle.ConstantTimeCompare([]byte(hex.EncodeToString(k)), []byte(h.Hash)) == 1
}

var pinRe = regexp.MustCompile(`^[0-9]{4,8}$`)
var proRe = regexp.MustCompile(`^[A-Za-z0-9]([A-Za-z0-9.-]{0,98}[A-Za-z0-9])?:[0-9]{1,5}$`)

func openStore(file string) *store {
	st := &store{file: file}
	b, err := os.ReadFile(file)
	if err != nil {
		b, err = os.ReadFile(file + ".bak")
	}
	if err == nil {
		var s settings
		if json.Unmarshal(b, &s) == nil {
			st.s = s
		} else {
			os.WriteFile(file+".bad", b, 0o600)
		}
	}
	if len(st.s.Screens) == 0 && st.s.Pro != "" {
		st.s.Screens = []screen{{"main", "ProPresenter", st.s.Pro}}
	}
	st.s.Pro = ""
	return st
}
func (st *store) get() settings { st.mu.Lock(); defer st.mu.Unlock(); return st.s }
func (st *store) change(f func(*settings)) error {
	st.mu.Lock()
	defer st.mu.Unlock()
	n := st.s
	n.Devices = append([]string(nil), st.s.Devices...)
	n.Screens = append([]screen(nil), st.s.Screens...)
	f(&n)
	b, _ := json.MarshalIndent(n, "", " ")
	if err := os.MkdirAll(filepath.Dir(st.file), 0o700); err != nil {
		return err
	}
	if err := os.WriteFile(st.file+".new", b, 0o600); err != nil {
		return err
	}
	if old, err := os.ReadFile(st.file); err == nil {
		os.WriteFile(st.file+".bak", old, 0o600)
	}
	if err := os.Rename(st.file+".new", st.file); err != nil {
		return err
	}
	st.s = n
	return nil
}
