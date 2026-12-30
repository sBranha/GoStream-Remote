package main

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
)

type settings struct {
	file      string
	Items     []item
	Salt, Pin string
	StayIn    bool // logged in to Admin until somebody presses Log out
}

var pinRe = regexp.MustCompile(`^[0-9]{4,8}$`)

func load(file string) *settings {
	for _, f := range []string{file, file + ".bak"} {
		var s settings
		if b, err := os.ReadFile(f); err == nil && json.Unmarshal(b, &s) == nil && s.Items != nil {
			s.file = file
			return &s
		}
	}
	return &settings{file: file, Items: []item{}} // brand new: blank
}
func (s *settings) save() error {
	b, _ := json.MarshalIndent(s, "", " ")
	if err := os.MkdirAll(filepath.Dir(s.file), 0o700); err != nil {
		return err
	}
	if err := os.WriteFile(s.file+".new", b, 0o600); err != nil {
		return err
	}
	if old, err := os.ReadFile(s.file); err == nil {
		os.WriteFile(s.file+".bak", old, 0o600)
	}
	return os.Rename(s.file+".new", s.file)
}
func hash(pin, salt string) string {
	k, _ := pbkdf2.Key(sha256.New, pin, []byte(salt), 120000, 32)
	return hex.EncodeToString(k)
}
func (s *settings) setPin(p string) {
	b := make([]byte, 16)
	rand.Read(b)
	s.Salt = hex.EncodeToString(b)
	s.Pin = hash(p, s.Salt)
}
func (s *settings) isPin(p string) bool {
	return s.Pin != "" && subtle.ConstantTimeCompare([]byte(hash(p, s.Salt)), []byte(s.Pin)) == 1
}
