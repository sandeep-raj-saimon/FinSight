package authn

import (
	"context"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"io"
	"math/big"
	"net/http"
	"sync"
	"time"
)

const (
	keyLifetime     = 10 * time.Minute
	refreshCooldown = 10 * time.Second
	maxKeySetBytes  = 256 * 1024
)

type keyCache struct {
	url    string
	client *http.Client

	mu          sync.Mutex
	keys        map[string]*rsa.PublicKey
	updatedAt   time.Time
	attemptedAt time.Time
	refreshErr  error
	refreshing  chan struct{}
}

type jwk struct {
	ID       string   `json:"kid"`
	Type     string   `json:"kty"`
	Use      string   `json:"use"`
	Alg      string   `json:"alg"`
	Ops      []string `json:"key_ops"`
	Modulus  string   `json:"n"`
	Exponent string   `json:"e"`
}

func (c *keyCache) lookup(ctx context.Context, id string) (*rsa.PublicKey, error) {
	c.mu.Lock()
	if key := c.keys[id]; key != nil && time.Since(c.updatedAt) < keyLifetime {
		c.mu.Unlock()
		return key, nil
	}
	if inflight := c.refreshing; inflight != nil {
		c.mu.Unlock()
		select {
		case <-ctx.Done():
			return nil, ErrUnavailable
		case <-inflight:
			c.mu.Lock()
		}
		defer c.mu.Unlock()
		return c.cachedResult(id)
	}
	if time.Since(c.attemptedAt) < refreshCooldown {
		defer c.mu.Unlock()
		return c.cachedResult(id)
	}
	c.refreshing = make(chan struct{})
	c.mu.Unlock()

	// The HTTP client bounds the refresh. A canceled caller must not poison
	// a refresh shared by other callers.
	keys, err := c.fetch(context.WithoutCancel(ctx))
	c.mu.Lock()
	defer c.mu.Unlock()
	c.refreshErr = err
	c.attemptedAt = time.Now()
	if err == nil {
		c.keys = keys
		c.updatedAt = c.attemptedAt
	}
	close(c.refreshing)
	c.refreshing = nil
	return c.cachedResult(id)
}

// cachedResult requires c.mu.
func (c *keyCache) cachedResult(id string) (*rsa.PublicKey, error) {
	if c.refreshErr != nil {
		return nil, ErrUnavailable
	}
	if key := c.keys[id]; key != nil && time.Since(c.updatedAt) < keyLifetime {
		return key, nil
	}
	return nil, ErrInvalidToken
}

func (c *keyCache) fetch(ctx context.Context) (map[string]*rsa.PublicKey, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url, nil)
	if err != nil {
		return nil, ErrUnavailable
	}
	response, err := c.client.Do(request)
	if err != nil {
		return nil, ErrUnavailable
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, ErrUnavailable
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, maxKeySetBytes+1))
	if err != nil || len(body) > maxKeySetBytes {
		return nil, ErrUnavailable
	}
	var set struct {
		Keys []jwk `json:"keys"`
	}
	if err := json.Unmarshal(body, &set); err != nil {
		return nil, ErrUnavailable
	}

	keys := make(map[string]*rsa.PublicKey, len(set.Keys))
	for _, item := range set.Keys {
		if !item.forVerification() {
			continue
		}
		key, ok := item.publicKey()
		if !ok || keys[item.ID] != nil {
			return nil, ErrUnavailable
		}
		keys[item.ID] = key
	}
	if len(keys) == 0 {
		return nil, ErrUnavailable
	}
	return keys, nil
}

func (k jwk) forVerification() bool {
	if k.Type != "RSA" || k.Use != "" && k.Use != "sig" ||
		k.Alg != "" && k.Alg != "RS256" || len(k.ID) > 256 || !claimIdentifier(k.ID) {
		return false
	}
	if k.Ops == nil {
		return true
	}
	for _, op := range k.Ops {
		if op == "verify" {
			return true
		}
	}
	return false
}

func (k jwk) publicKey() (*rsa.PublicKey, bool) {
	modulus, nErr := base64.RawURLEncoding.Strict().DecodeString(k.Modulus)
	exponent, eErr := base64.RawURLEncoding.Strict().DecodeString(k.Exponent)
	if nErr != nil || eErr != nil || len(modulus) < 256 || len(modulus) > 1024 ||
		len(exponent) == 0 || len(exponent) > 4 {
		return nil, false
	}
	n := new(big.Int).SetBytes(modulus)
	e := new(big.Int).SetBytes(exponent).Int64()
	if n.BitLen() < 2048 || n.Bit(0) != 1 || e < 3 || e > 1<<31-1 || e%2 == 0 {
		return nil, false
	}
	return &rsa.PublicKey{N: n, E: int(e)}, true
}
