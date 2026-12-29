// Add to internal/taste via go test -overlay only. Never part of the gateway binary.
package taste

import (
	"context"
	"errors"
	"fmt"
	"html"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"
)

// deviceStore keeps photos and files in memory and serves them itself, where the
// real gateway uses S3 and signed links.
type deviceStore struct{ files sync.Map }
type deviceFile struct {
	data []byte
	kind string
}

func (d *deviceStore) Put(_ context.Context, key string, data []byte, kind string) error {
	d.files.Store(key, deviceFile{data, kind})
	return nil
}
func (d *deviceStore) Get(_ context.Context, key string, _ int64) ([]byte, error) {
	if f, ok := d.files.Load(key); ok {
		return f.(deviceFile).data, nil
	}
	return nil, errors.New("no such file")
}
func (d *deviceStore) Link(_ context.Context, key string, _ time.Duration) (string, error) {
	return "http://127.0.0.1:56975/qa-file/" + key, nil
}
func (d *deviceStore) DownloadLink(ctx context.Context, key, _ string, ttl time.Duration) (string, error) {
	return d.Link(ctx, key, ttl)
}
func (d *deviceStore) DeleteFile(_ context.Context, key string) error {
	d.files.Delete(key)
	return nil
}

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
	// The real catalogue, from MUSIC_SERVICE_URL.
	a.music = newMusicService()
	a.spotify.authorizeURL = "http://127.0.0.1:56975/qa-consent"
	a.spotify.redirect = "exp://127.0.0.1:8097/--/spotify"
	store := &deviceStore{}
	a.photos = store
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
		if key, ok := strings.CutPrefix(r.URL.Path, "/qa-file/"); ok {
			f, ok := store.files.Load(key)
			if !ok {
				w.WriteHeader(404)
				return
			}
			w.Header().Set("Content-Type", f.(deviceFile).kind)
			w.Write(f.(deviceFile).data)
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
