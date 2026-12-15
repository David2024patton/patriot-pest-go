package data

import (
	"database/sql"
	"fmt"
	"strings"
)

// SignupResult reports the outcome of a website signup. Err carries the
// underlying failure for server logs only — Message is what the user sees.
type SignupResult struct {
	OK      bool
	Message string
	Err     error
}

// CreateSignup writes a website signup into the customers table with
// source='website' so marketing tracking can attribute it. Dedupes on email:
// a returning email updates the row instead of creating a duplicate.
// dbPath is the configured catalog path — never a second hardcoded location.
// referral is the visitor's normalized referral code ("" when none was
// given); it is stored in customers.referral_code when that column can
// be ensured (see ensureReferralCodeColumn).
func CreateSignup(dbPath, name, email, phone, city, state, zip, referral string) SignupResult {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return SignupResult{false, "Email is required.", nil}
	}

	db, err := sql.Open("sqlite", "file:"+dbPath+"?_pragma=journal_mode(WAL)&_busy_timeout=5000")
	if err != nil {
		return SignupResult{false, "Could not open the database.", fmt.Errorf("signup open db: %w", err)}
	}
	defer db.Close()

	hasReferral := ensureReferralCodeColumn(db)

	var id int
	err = db.QueryRow(`SELECT id FROM customers WHERE email = ? COLLATE NOCASE LIMIT 1`, email).Scan(&id)
	if err == sql.ErrNoRows {
		if hasReferral {
			_, err = db.Exec(`INSERT INTO customers (name, email, phone, city, state, zip, status, source, district, referral_code)
				VALUES (?, ?, ?, ?, ?, ?, 'active', 'website', 'wa', ?)`,
				strings.TrimSpace(name), email, strings.TrimSpace(phone),
				strings.TrimSpace(city), strings.TrimSpace(state), strings.TrimSpace(zip),
				strings.TrimSpace(referral))
		} else {
			_, err = db.Exec(`INSERT INTO customers (name, email, phone, city, state, zip, status, source, district)
				VALUES (?, ?, ?, ?, ?, ?, 'active', 'website', 'wa')`,
				strings.TrimSpace(name), email, strings.TrimSpace(phone),
				strings.TrimSpace(city), strings.TrimSpace(state), strings.TrimSpace(zip))
		}
		if err != nil {
			return SignupResult{false, "Could not save your account.", fmt.Errorf("signup insert: %w", err)}
		}
		return SignupResult{true, "Account created. Check your email for what happens next.", nil}
	}
	if err != nil {
		return SignupResult{false, "Could not save your account.", fmt.Errorf("signup lookup: %w", err)}
	}
	// Existing email: refresh contact info rather than duplicate. A
	// referral code is only overwritten by a new non-empty one, so a
	// later code-less submission never erases the stored code.
	if hasReferral {
		_, err = db.Exec(`UPDATE customers SET name = COALESCE(NULLIF(?, ''), name), phone = COALESCE(NULLIF(?, ''), phone),
			city = COALESCE(NULLIF(?, ''), city), state = COALESCE(NULLIF(?, ''), state), zip = COALESCE(NULLIF(?, ''), zip),
			referral_code = COALESCE(NULLIF(?, ''), referral_code),
			updated_at = datetime('now') WHERE id = ?`,
			strings.TrimSpace(name), strings.TrimSpace(phone), strings.TrimSpace(city), strings.TrimSpace(state), strings.TrimSpace(zip),
			strings.TrimSpace(referral), id)
	} else {
		_, err = db.Exec(`UPDATE customers SET name = COALESCE(NULLIF(?, ''), name), phone = COALESCE(NULLIF(?, ''), phone),
			city = COALESCE(NULLIF(?, ''), city), state = COALESCE(NULLIF(?, ''), state), zip = COALESCE(NULLIF(?, ''), zip),
			updated_at = datetime('now') WHERE id = ?`,
			strings.TrimSpace(name), strings.TrimSpace(phone), strings.TrimSpace(city), strings.TrimSpace(state), strings.TrimSpace(zip), id)
	}
	if err != nil {
		return SignupResult{false, "Could not update your account.", fmt.Errorf("signup update: %w", err)}
	}
	return SignupResult{true, "Welcome back. Your account details were updated.", nil}
}

// ensureReferralCodeColumn adds customers.referral_code when the
// customers table exists but predates the column, following the same
// idempotent PRAGMA-check + ALTER pattern as the analytics schema
// migrations. It reports whether the column is usable; any failure
// (including a database with no customers table at all) leaves the
// caller on the pre-referral column set, so storing the signup itself
// is never blocked by the referral storage.
func ensureReferralCodeColumn(db *sql.DB) bool {
	rows, err := db.Query(`PRAGMA table_info(customers)`)
	if err != nil {
		return false
	}
	found, has := false, false
	for rows.Next() {
		var cid int
		var name, typ string
		var notnull int
		var dflt any
		var pk int
		if err := rows.Scan(&cid, &name, &typ, &notnull, &dflt, &pk); err != nil {
			rows.Close()
			return false
		}
		found = true
		if name == "referral_code" {
			has = true
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return false
	}
	if !found {
		return false // no customers table in this database
	}
	if has {
		return true
	}
	if _, err := db.Exec(`ALTER TABLE customers ADD COLUMN referral_code TEXT`); err != nil {
		return false
	}
	return true
}
