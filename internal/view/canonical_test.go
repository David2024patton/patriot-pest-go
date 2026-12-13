package view

import (
	"net/http/httptest"
	"testing"
)

// TestCanonicalAlwaysApex verifies every page's canonical URL points at the
// apex version of its path, whatever host the request arrived on.
func TestCanonicalAlwaysApex(t *testing.T) {
	for _, host := range []string{"patriotpest.pro", "www.patriotpest.pro", "evil.example.com"} {
		r := httptest.NewRequest("GET", "https://"+host+"/services", nil)
		if got := canonical(r); got != "https://patriotpest.pro/services" {
			t.Fatalf("host %s: canonical = %q, want apex URL", host, got)
		}
		if got := SiteBase(r); got != "https://patriotpest.pro" {
			t.Fatalf("host %s: SiteBase = %q, want apex base", host, got)
		}
	}
}
