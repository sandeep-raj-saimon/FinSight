const loopbackHosts = ["localhost", "127.0.0.1", "[::1]"];

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function parseURL(name: string, value: string): URL {
  try {
    return new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }
}

function isBareOrigin(url: URL): boolean {
  return !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
}

function isLoopback(url: URL): boolean {
  return loopbackHosts.includes(url.hostname);
}

export function appOrigin(): string {
  const url = parseURL("APP_BASE_URL", required("APP_BASE_URL"));
  if (!isBareOrigin(url) || (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback(url)))) {
    throw new Error("APP_BASE_URL must be an HTTPS origin or a loopback HTTP origin.");
  }
  return url.origin;
}

export function sessionAPIOrigin(appBaseUrl = appOrigin()): string {
  const localApp = isLoopback(parseURL("APP_BASE_URL", appBaseUrl));
  const value = process.env.FINSIGHT_API_BASE_URL ?? (localApp ? "http://127.0.0.1:8080" : undefined);
  if (!value) throw new Error("FINSIGHT_API_BASE_URL is required for a non-loopback app.");
  const url = parseURL("FINSIGHT_API_BASE_URL", value);
  const localHTTP = localApp && url.protocol === "http:" && isLoopback(url);
  if (!isBareOrigin(url) || (url.protocol !== "https:" && !localHTTP)) {
    throw new Error("FINSIGHT_API_BASE_URL must be an HTTPS origin, or a loopback HTTP origin for a local app.");
  }
  return url.origin;
}

function hexKey(name: string): string {
  const value = required(name);
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error(`${name} must contain 64 hexadecimal characters.`);
  return value;
}

export function webConfig() {
  const appBaseUrl = appOrigin();
  sessionAPIOrigin(appBaseUrl);
  const domain = required("AUTH0_DOMAIN");
  const issuer = parseURL("AUTH0_DOMAIN", domain.includes("://") ? domain : `https://${domain}`);
  if (issuer.protocol !== "https:" || !isBareOrigin(issuer)) {
    throw new Error("AUTH0_DOMAIN must identify an HTTPS Auth0 tenant.");
  }
  // Preserve an explicit issuer port only for a TLS-protected local test fixture.
  const localFixture = process.env.NODE_ENV !== "production" && issuer.hostname === "localhost" &&
    Boolean(issuer.port) && isLoopback(parseURL("APP_BASE_URL", appBaseUrl));
  if (issuer.port && !localFixture) throw new Error("AUTH0_DOMAIN must use the standard HTTPS port.");

  const databaseURL = required("FINSIGHT_WEB_DATABASE_URL");
  const database = parseURL("FINSIGHT_WEB_DATABASE_URL", databaseURL);
  if (!(["postgres:", "postgresql:"].includes(database.protocol)) || !database.hostname || !database.pathname.slice(1)) {
    throw new Error("FINSIGHT_WEB_DATABASE_URL must name a PostgreSQL host and database.");
  }
  return {
    appBaseUrl,
    domain: issuer.origin,
    localFixture,
    clientId: required("AUTH0_CLIENT_ID"),
    clientSecret: required("AUTH0_CLIENT_SECRET"),
    audience: required("FINSIGHT_AUTH0_AUDIENCE"),
    auth0Secret: hexKey("AUTH0_SECRET"),
    databaseURL,
    databaseKey: hexKey("FINSIGHT_WEB_SESSION_KEY"),
  };
}
