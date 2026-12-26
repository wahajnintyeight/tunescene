// Add to internal/taste via go test -overlay only. Never part of the gateway binary.
package taste

import (
	"context"
	"fmt"
	"html"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"testing"
	"time"
)

func TestDeviceSession(t *testing.T) {
	stop := os.Getenv("SOCIAL_QA_STOP")
	if stop == "" {
		t.Skip()
	}
	db := testDatabase(t)
	valid := regexp.MustCompile("^qa[0-9]{2}$")
	a := &api{db: db, weights: [5]float64{35, 35, 15, 10, 5}, verify: func(_ context.Context, uid string) (identity, error) {
		if !valid.MatchString(uid) {
			return identity{}, denied
		}
		return identity{uid, true}, nil
	}}
	// Stand-in for Spotify: canned data and a local consent page that returns to Expo Go.
	a.spotify = testSpotifyClient(t)
	a.spotify.authorizeURL = "http://127.0.0.1:56975/qa-consent"
	a.spotify.redirect = "exp://127.0.0.1:8097/--/spotify"
	ln, err := net.Listen("tcp", "127.0.0.1:56975")
	if err != nil {
		t.Fatal(err)
	}
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/qa-consent" {
			back := html.EscapeString(a.spotify.redirect + "?state=" + url.QueryEscape(r.URL.Query().Get("state")))
			w.Header().Set("Content-Type", "text/html")
			fmt.Fprintf(w, `<meta name=viewport content="width=device-width"><h1>QA consent page</h1><p><a href="%[1]s&amp;code=good">Agree</a><p><a href="%[1]s&amp;error=access_denied">Cancel</a>`, back)
			return
		}
		w.Header().Set("X-Social-API", "1")
		a.ServeHTTP(w, r)
	})}
	defer server.Close()
	failures := make(chan error, 1)
	go func() { failures <- server.Serve(ln) }()
	tick := time.NewTicker(time.Second)
	defer tick.Stop()
	for {
		select {
		case e := <-failures:
			t.Fatal(e)
		case <-tick.C:
			if _, e := os.Stat(stop); e == nil {
				return
			}
		}
	}
}
