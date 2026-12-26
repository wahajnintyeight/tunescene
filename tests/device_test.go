// Add to internal/taste via go test -overlay only. Never part of the gateway binary.
package taste

import (
	"context"
	"net"
	"net/http"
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
	a.spotify = testSpotifyClient(t)
	ln, err := net.Listen("tcp", "127.0.0.1:56975")
	if err != nil {
		t.Fatal(err)
	}
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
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
