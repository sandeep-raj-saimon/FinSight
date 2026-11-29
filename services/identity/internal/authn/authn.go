package authn

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/golang-jwt/jwt/v5"
)

var (
	ErrInvalidToken = errors.New("invalid access token")
	ErrUnavailable  = errors.New("token verification unavailable")
)

const maxAccessTokenLifetime = 10 * time.Minute

type Config struct {
	Issuer, Audience, WebClientID string
	HTTPClient                    *http.Client
}

type Principal struct {
	Issuer, Subject string
	Scopes          map[string]bool
}

type Validator struct {
	parser      *jwt.Parser
	issuer      string
	audience    string
	webClientID string
	keys        *keyCache
}

type accessClaims struct {
	jwt.RegisteredClaims
	AuthorizedParty string `json:"azp"`
	GrantType       string `json:"gty"`
	Scope           string `json:"scope"`
	SubjectProfile  string `json:"sub_profile"`
	Actor           any    `json:"act"`
}

func New(config Config) (*Validator, error) {
	issuer, err := url.Parse(config.Issuer)
	if err != nil || issuer.Scheme != "https" || issuer.Hostname() == "" ||
		issuer.User != nil || issuer.Path != "/" || issuer.RawPath != "" ||
		issuer.RawQuery != "" || issuer.ForceQuery || issuer.Fragment != "" ||
		issuer.String() != config.Issuer {
		return nil, errors.New("Auth0 issuer must be an HTTPS origin with a trailing slash")
	}
	if !claimIdentifier(config.Audience) || !claimIdentifier(config.WebClientID) ||
		config.Audience == config.WebClientID {
		return nil, errors.New("Auth0 API audience and web client ID must be distinct nonempty values")
	}

	client := http.Client{}
	if config.HTTPClient != nil {
		client = *config.HTTPClient
	}
	client.Timeout = 3 * time.Second
	client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	keysURL := issuer.ResolveReference(&url.URL{Path: "/.well-known/jwks.json"})
	return &Validator{
		parser: jwt.NewParser(
			jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
			jwt.WithIssuer(config.Issuer),
			jwt.WithAudience(config.Audience),
			jwt.WithExpirationRequired(),
			jwt.WithIssuedAt(),
			jwt.WithStrictDecoding(),
		),
		issuer:      config.Issuer,
		audience:    config.Audience,
		webClientID: config.WebClientID,
		keys:        &keyCache{url: keysURL.String(), client: &client},
	}, nil
}

func (v *Validator) Validate(ctx context.Context, rawToken string) (Principal, error) {
	if len(rawToken) == 0 || len(rawToken) > 8192 {
		return Principal{}, ErrInvalidToken
	}

	claims := &accessClaims{}
	token, err := v.parser.ParseWithClaims(rawToken, claims, func(token *jwt.Token) (any, error) {
		kid, ok := token.Header["kid"].(string)
		if _, critical := token.Header["crit"]; critical || !ok || len(kid) > 256 || !claimIdentifier(kid) {
			return nil, ErrInvalidToken
		}
		// Unverified claims can reject a request early, but only verification can accept it.
		if claims.Issuer != v.issuer || !slices.Contains(claims.Audience, v.audience) || !v.userClaims(claims) {
			return nil, ErrInvalidToken
		}
		return v.keys.lookup(ctx, kid)
	})
	if errors.Is(err, ErrUnavailable) {
		return Principal{}, ErrUnavailable
	}
	if err != nil || !token.Valid {
		return Principal{}, ErrInvalidToken
	}

	scopes := make(map[string]bool)
	for _, scope := range strings.Split(claims.Scope, " ") {
		if scope != "" {
			scopes[scope] = true
		}
	}
	return Principal{Issuer: claims.Issuer, Subject: claims.Subject, Scopes: scopes}, nil
}

func (v *Validator) userClaims(claims *accessClaims) bool {
	if claims.AuthorizedParty != v.webClientID || !claimIdentifier(claims.Subject) ||
		strings.HasSuffix(claims.Subject, "@clients") || claims.IssuedAt == nil || claims.ExpiresAt == nil ||
		claims.Actor != nil || claims.SubjectProfile != "" && claims.SubjectProfile != "user" {
		return false
	}
	lifetime := claims.ExpiresAt.Sub(claims.IssuedAt.Time)
	if lifetime <= 0 || lifetime > maxAccessTokenLifetime {
		return false
	}
	now := time.Now()
	if !now.Before(claims.ExpiresAt.Time) || now.Before(claims.IssuedAt.Time) ||
		claims.NotBefore != nil && now.Before(claims.NotBefore.Time) {
		return false
	}
	switch claims.GrantType {
	case "", "refresh_token":
		return true
	default:
		return false
	}
}

func claimIdentifier(value string) bool {
	return value != "" && strings.IndexFunc(value, func(char rune) bool {
		return unicode.IsSpace(char) || unicode.IsControl(char)
	}) == -1
}
