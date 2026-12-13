package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// TestWWWRedirectsToApex verifies the www host 301-redirects to the same
// path (with query) on the apex domain, the site's one canonical host.
func TestWWWRedirectsToApex(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Error("next handler must not run for a www request")
	})
	req := httptest.NewRequest(http.MethodGet, "https://www.patriotpest.pro/services?x=1", nil)
	rec := httptest.NewRecorder()
	WWWRedirect(next).ServeHTTP(rec, req)
	if rec.Code != http.StatusMovedPermanently {
		t.Fatalf("status = %d, want 301", rec.Code)
	}
	if loc := rec.Header().Get("Location"); loc != "https://patriotpest.pro/services?x=1" {
		t.Fatalf("Location = %q, want apex URL with path and query", loc)
	}
}

// TestWWWRedirectPassesOtherHosts verifies the apex host itself and the
// report host pass through untouched.
func TestWWWRedirectPassesOtherHosts(t *testing.T) {
	for _, host := range []string{"patriotpest.pro", "report.patriotpest.pro", "www.patriotpest.pro:443"} {
		ran := false
		next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { ran = true })
		req := httptest.NewRequest(http.MethodGet, "https://"+host+"/", nil)
		rec := httptest.NewRecorder()
		WWWRedirect(next).ServeHTTP(rec, req)
		if host == "www.patriotpest.pro:443" {
			if rec.Code != http.StatusMovedPermanently {
				t.Fatalf("host %s: status = %d, want 301 (port must be ignored)", host, rec.Code)
			}
			continue
		}
		if !ran {
			t.Fatalf("host %s: next handler did not run", host)
		}
	}
}
