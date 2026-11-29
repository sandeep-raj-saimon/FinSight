package main

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/authn"
	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/health"
	"github.com/sandeep-raj-saimon/FinSight/services/identity/internal/session"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		log.Print(err)
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	addr := os.Getenv("FINSIGHT_API_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	_, port, err := net.SplitHostPort(addr)
	if portNumber, parseErr := strconv.ParseUint(port, 10, 16); err != nil || parseErr != nil || portNumber == 0 {
		return errors.New("FINSIGHT_API_ADDR must contain a host and a valid port")
	}
	issuer := os.Getenv("FINSIGHT_AUTH0_ISSUER")
	audience := os.Getenv("FINSIGHT_AUTH0_AUDIENCE")
	clientID := os.Getenv("FINSIGHT_AUTH0_WEB_CLIENT_ID")
	for _, setting := range []struct{ name, value string }{
		{"FINSIGHT_AUTH0_ISSUER", issuer},
		{"FINSIGHT_AUTH0_AUDIENCE", audience},
		{"FINSIGHT_AUTH0_WEB_CLIENT_ID", clientID},
	} {
		if setting.value == "" {
			return errors.New(setting.name + " is required")
		}
	}
	auth, err := authn.New(authn.Config{Issuer: issuer, Audience: audience, WebClientID: clientID})
	if err != nil {
		return errors.New("the FINSIGHT_AUTH0_ISSUER, FINSIGHT_AUTH0_AUDIENCE or FINSIGHT_AUTH0_WEB_CLIENT_ID configuration is invalid")
	}
	dsn := os.Getenv("FINSIGHT_IDENTITY_DATABASE_URL")
	if dsn == "" {
		return errors.New("FINSIGHT_IDENTITY_DATABASE_URL is required")
	}
	dbConfig, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return errors.New("FINSIGHT_IDENTITY_DATABASE_URL is invalid")
	}
	startup, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	pool, err := pgxpool.NewWithConfig(startup, dbConfig)
	if err != nil {
		return errors.New("the identity database connection could not be initialized")
	}
	defer pool.Close()
	if err := pool.Ping(startup); err != nil {
		return errors.New("the identity database is unavailable")
	}

	store := session.NewStore(pool)
	server := &http.Server{
		Addr:              addr,
		Handler:           health.WithProbes(session.Handler(auth, store), store.Ready),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      12 * time.Second,
		IdleTimeout:       time.Minute,
		MaxHeaderBytes:    32 * 1024,
	}
	result := make(chan error, 1)
	go func() { result <- server.ListenAndServe() }()
	select {
	case err := <-result:
		if !errors.Is(err, http.ErrServerClosed) {
			return errors.New("the identity API could not start its HTTP listener")
		}
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdown); err != nil {
			return errors.New("the identity API did not shut down cleanly")
		}
	}
	return nil
}
