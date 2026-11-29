package authn

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"math/big"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	testIssuer   = "https://synthetic.invalid/"
	testAudience = "https://api.synthetic.invalid"
	testClient   = "synthetic-web-client"
)

func TestValidateAccessToken(t *testing.T) {
	key := signingKey(t)
	wrongKey := signingKey(t)
	provider := &syntheticJWKS{body: keySet(t, "signing", key), status: http.StatusOK}
	validator := newTestValidator(t, provider)
	now := time.Now().Truncate(time.Second)
	for _, test := range []struct {
		name   string
		change func(jwt.MapClaims)
		key    *rsa.PrivateKey
		valid  bool
	}{
		{name: "initial login", valid: true},
		{name: "refresh", change: func(c jwt.MapClaims) { c["gty"] = "refresh_token" }, valid: true},
		{name: "machine grant", change: func(c jwt.MapClaims) { c["gty"] = "client-credentials" }},
		{name: "machine subject", change: func(c jwt.MapClaims) { c["sub"] = "synthetic@clients" }},
		{name: "service subject profile", change: func(c jwt.MapClaims) { c["sub_profile"] = "service" }},
		{name: "delegated actor", change: func(c jwt.MapClaims) { c["act"] = map[string]string{"sub": "agent"} }},
		{name: "another grant", change: func(c jwt.MapClaims) { c["gty"] = "password" }},
		{name: "blank subject", change: func(c jwt.MapClaims) { c["sub"] = " " }},
		{name: "wrong issuer", change: func(c jwt.MapClaims) { c["iss"] = "https://another.invalid/" }},
		{name: "wrong client", change: func(c jwt.MapClaims) { c["azp"] = "another-client" }},
		{name: "no authorized party", change: func(c jwt.MapClaims) { delete(c, "azp") }},
		{name: "ID token audience", change: func(c jwt.MapClaims) { c["aud"] = testClient }},
		{name: "expired", change: func(c jwt.MapClaims) { c["exp"] = now.Add(-time.Second).Unix() }},
		{name: "not issued yet", change: func(c jwt.MapClaims) { c["iat"] = now.Add(time.Minute).Unix() }},
		{name: "missing issued at", change: func(c jwt.MapClaims) { delete(c, "iat") }},
		{name: "missing expiry", change: func(c jwt.MapClaims) { delete(c, "exp") }},
		{name: "not yet valid", change: func(c jwt.MapClaims) { c["nbf"] = now.Add(time.Minute).Unix() }},
		{name: "overlong lifetime", change: func(c jwt.MapClaims) { c["exp"] = now.Add(11 * time.Minute).Unix() }},
		{name: "wrong signature", key: wrongKey},
	} {
		t.Run(test.name, func(t *testing.T) {
			claims := testClaims(now)
			if test.change != nil {
				test.change(claims)
			}
			privateKey := test.key
			if privateKey == nil {
				privateKey = key
			}
			principal, err := validator.Validate(context.Background(), sign(t, "signing", privateKey, claims))
			if !test.valid {
				if !errors.Is(err, ErrInvalidToken) {
					t.Fatalf("expected invalid token, got %v", err)
				}
				return
			}
			if err != nil || principal.Issuer != testIssuer || principal.Subject != "auth0|synthetic" ||
				!principal.Scopes["read:session"] || !principal.Scopes["write:session"] || principal.Scopes["read"] {
				t.Fatalf("unexpected principal or error: %+v %v", principal, err)
			}
		})
	}
	if provider.calls != 1 {
		t.Fatalf("expected one JWKS request for cached key, got %d", provider.calls)
	}
	otherMethod := jwt.NewWithClaims(jwt.SigningMethodHS256, testClaims(now))
	otherMethod.Header["kid"] = "signing"
	otherToken, err := otherMethod.SignedString([]byte("synthetic"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := validator.Validate(context.Background(), otherToken); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("accepted JWT with wrong signing method: %v", err)
	}
}

func TestKeyRotationAndOutage(t *testing.T) {
	first := signingKey(t)
	next := signingKey(t)
	provider := &syntheticJWKS{body: keySet(t, "first", first), status: http.StatusOK}
	validator := newTestValidator(t, provider)
	now := time.Now().Truncate(time.Second)
	firstToken := sign(t, "first", first, testClaims(now))
	nextToken := sign(t, "next", next, testClaims(now))

	if _, err := validator.Validate(context.Background(), firstToken); err != nil {
		t.Fatal(err)
	}
	if _, err := validator.Validate(context.Background(), nextToken); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("expected unknown key during refresh cooldown, got %v", err)
	}
	if provider.calls != 1 {
		t.Fatalf("unknown key bypassed refresh cooldown: %d requests", provider.calls)
	}
	validator.keys.attemptedAt = time.Time{}
	provider.body = keySet(t, "next", next)
	if _, err := validator.Validate(context.Background(), nextToken); err != nil {
		t.Fatalf("rotated key did not verify: %v", err)
	}
	if _, err := validator.Validate(context.Background(), firstToken); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("expected replaced key to be denied, got %v", err)
	}

	validator.keys.attemptedAt = time.Time{}
	provider.status = http.StatusServiceUnavailable
	if _, err := validator.Validate(context.Background(), firstToken); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("unexpected result during key service outage: %v", err)
	}
	if _, err := validator.Validate(context.Background(), nextToken); err != nil {
		t.Fatalf("fresh cached key failed during provider outage: %v", err)
	}
	validator.keys.updatedAt = time.Time{}
	if _, err := validator.Validate(context.Background(), nextToken); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("stale cached key should fail closed: %v", err)
	}
}

func TestInvalidConfiguration(t *testing.T) {
	for _, issuer := range []string{
		"http://synthetic.invalid/", "https://synthetic.invalid", "https://synthetic.invalid/path/",
		"https://user@synthetic.invalid/", "https://synthetic.invalid/?test", "https://synthetic.invalid/#fragment",
	} {
		if _, err := New(Config{Issuer: issuer, Audience: testAudience, WebClientID: testClient}); err == nil {
			t.Fatalf("accepted invalid issuer: %s", issuer)
		}
	}
	if _, err := New(Config{Issuer: testIssuer, Audience: testClient, WebClientID: testClient}); err == nil {
		t.Fatal("accepted an API audience equal to the client ID")
	}
}

type syntheticJWKS struct {
	body   string
	status int
	calls  int
}

func (p *syntheticJWKS) RoundTrip(request *http.Request) (*http.Response, error) {
	if request.URL.String() != testIssuer+".well-known/jwks.json" || request.Method != http.MethodGet {
		return nil, errors.New("unexpected key set URL or method")
	}
	p.calls++
	return &http.Response{StatusCode: p.status, Body: io.NopCloser(strings.NewReader(p.body))}, nil
}

func newTestValidator(t *testing.T, provider *syntheticJWKS) *Validator {
	t.Helper()
	validator, err := New(Config{
		Issuer: testIssuer, Audience: testAudience, WebClientID: testClient,
		HTTPClient: &http.Client{Transport: provider},
	})
	if err != nil {
		t.Fatal(err)
	}
	return validator
}

func testClaims(now time.Time) jwt.MapClaims {
	return jwt.MapClaims{
		"iss": testIssuer, "sub": "auth0|synthetic", "aud": []string{testAudience, testIssuer + "userinfo"},
		"azp": testClient, "iat": now.Unix(), "exp": now.Add(10 * time.Minute).Unix(),
		"scope": "read:session write:session",
	}
}

func signingKey(t *testing.T) *rsa.PrivateKey {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	return key
}

func sign(t *testing.T, keyID string, key *rsa.PrivateKey, claims jwt.MapClaims) string {
	t.Helper()
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	token.Header["kid"] = keyID
	value, err := token.SignedString(key)
	if err != nil {
		t.Fatal(err)
	}
	return value
}

func keySet(t *testing.T, keyID string, key *rsa.PrivateKey) string {
	t.Helper()
	value, err := json.Marshal(map[string][]jwk{"keys": {{
		ID: keyID, Type: "RSA", Use: "sig", Alg: "RS256",
		Modulus:  base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
		Exponent: base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
	}}})
	if err != nil {
		t.Fatal(err)
	}
	return string(value)
}
