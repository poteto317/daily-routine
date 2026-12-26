/**
 * 本番／デモ（Vercel）向けのセキュリティヘッダー正本。
 * next.config.ts の headers() は CSP 以外を /:path* に載せ、ワーカー用 CSP を
 * /sw.js と /firebase-messaging-sw.js に載せる。
 * 文書の CSP は src/proxy.ts がリクエストごとに nonce を付けて返す。
 */

const CONNECT_SRC = [
  "'self'",
  "https://*.googleapis.com",
  "https://*.firebaseio.com",
  "https://*.cloudfunctions.net",
  "wss://*.firebaseio.com",
  "https://api.open-meteo.com",
  "https://nominatim.openstreetmap.org",
  "https://identitytoolkit.googleapis.com",
  "https://securetoken.googleapis.com",
  "https://firestore.googleapis.com",
  "https://firebaseinstallations.googleapis.com",
  "https://fcmregistrations.googleapis.com",
].join(" ");

const SHARED_CSP_PREFIX = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'self' https://*.firebaseapp.com https://*.google.com https://apis.google.com",
];

const buildCspSuffix = (connectSrc: string) => [
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src ${connectSrc}`,
  "worker-src 'self' blob:",
  "form-action 'self'",
];

/**
 * nonce を script-src に入れた文書用 CSP を返す。
 * 'unsafe-eval' を足すかは引数どおり。development のときだけ真にするのは呼び出し側。
 */
export const buildContentSecurityPolicy = (
  nonce: string,
  options: { allowUnsafeEval: boolean },
): string => {
  const scriptSrc = options.allowUnsafeEval
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  // App Check の reCAPTCHA は文書からのみ接続する。
  const connectSrc = CONNECT_SRC + " https://www.google.com/recaptcha/";
  return [...SHARED_CSP_PREFIX, scriptSrc, ...buildCspSuffix(connectSrc)].join(
    "; ",
  );
};

export const WORKER_CONTENT_SECURITY_POLICY = [
  ...SHARED_CSP_PREFIX,
  "script-src 'self' https://www.gstatic.com",
  ...buildCspSuffix(CONNECT_SRC),
].join("; ");

export const SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Permissions-Policy",
    value: "geolocation=(self), camera=(self), microphone=(), payment=()",
  },
];
