package data

import (
	"database/sql"
	"path/filepath"
	"testing"

	_ "modernc.org/sqlite"
)

// signup_test.go — CreateSignup referral storage. The customers table
// predates this codebase, so the fixture mirrors the columns the
// production table carries (per the INSERT/UPDATE in signup.go)
// WITHOUT referral_code, proving the idempotent migration adds it and
// the code lands on the row.

func seedCustomersDB(t *testing.T) string {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "test.db")
	db, err := sql.Open("sqlite", "file:"+dbPath)
	if err != nil {
		t.Fatalf("open fixture db: %v", err)
	}
	defer db.Close()
	_, err = db.Exec(`CREATE TABLE customers (
		id INTEGER PRIMARY KEY, name TEXT, email TEXT, phone TEXT,
		city TEXT, state TEXT, zip TEXT, status TEXT, source TEXT,
		district TEXT, updated_at TEXT)`)
	if err != nil {
		t.Fatalf("create customers fixture: %v", err)
	}
	return dbPath
}

func readReferral(t *testing.T, dbPath, email string) (string, bool) {
	t.Helper()
	db, err := sql.Open("sqlite", "file:"+dbPath)
	if err != nil {
		t.Fatalf("open db for readback: %v", err)
	}
	defer db.Close()
	var code sql.NullString
	err = db.QueryRow(`SELECT referral_code FROM customers WHERE email = ?`, email).Scan(&code)
	if err != nil {
		t.Fatalf("readback referral_code: %v", err)
	}
	return code.String, code.Valid
}

func TestCreateSignupStoresReferralCode(t *testing.T) {
	dbPath := seedCustomersDB(t)

	res := CreateSignup(dbPath, "Sam Lead", "sam@example.com", "5095550199", "Spokane", "WA", "99006", "WINTER26")
	if !res.OK {
		t.Fatalf("CreateSignup: %s (%v)", res.Message, res.Err)
	}
	code, _ := readReferral(t, dbPath, "sam@example.com")
	if code != "WINTER26" {
		t.Errorf("referral_code = %q, want WINTER26", code)
	}

	// A returning signup with no code must not erase the stored one.
	res = CreateSignup(dbPath, "Sam Lead", "sam@example.com", "5095550199", "Spokane", "WA", "99006", "")
	if !res.OK {
		t.Fatalf("CreateSignup update: %s (%v)", res.Message, res.Err)
	}
	code, _ = readReferral(t, dbPath, "sam@example.com")
	if code != "WINTER26" {
		t.Errorf("after code-less update referral_code = %q, want WINTER26 kept", code)
	}

	// A new non-empty code replaces the old one.
	res = CreateSignup(dbPath, "Sam Lead", "sam@example.com", "5095550199", "Spokane", "WA", "99006", "PATRIOT")
	if !res.OK {
		t.Fatalf("CreateSignup re-code: %s (%v)", res.Message, res.Err)
	}
	code, _ = readReferral(t, dbPath, "sam@example.com")
	if code != "PATRIOT" {
		t.Errorf("after re-code referral_code = %q, want PATRIOT", code)
	}
}

func TestCreateSignupWithoutReferralStillWorks(t *testing.T) {
	dbPath := seedCustomersDB(t)
	res := CreateSignup(dbPath, "Jo", "jo@example.com", "5095550100", "", "", "", "")
	if !res.OK {
		t.Fatalf("CreateSignup: %s (%v)", res.Message, res.Err)
	}
	code, _ := readReferral(t, dbPath, "jo@example.com")
	if code != "" {
		t.Errorf("referral_code = %q, want empty", code)
	}
}
