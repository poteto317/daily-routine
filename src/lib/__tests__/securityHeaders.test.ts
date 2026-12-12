import { SECURITY_HEADERS } from "../securityHeaders";

const contentSecurityPolicy = (): string => {
  const header = SECURITY_HEADERS.find(
    (item) => item.key === "Content-Security-Policy",
  );
  if (!header) {
    throw new Error("Content-Security-Policy が無い");
  }
  return header.value;
};

/** 設計「決めたこと」3・4 の期待リテラル（被テストモジュールを正本にしない） */
const EXPECTED_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'self' https://*.firebaseapp.com https://*.google.com https://apis.google.com",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.gstatic.com https://www.googleapis.com https://apis.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net wss://*.firebaseio.com https://api.open-meteo.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com",
  "worker-src 'self' blob:",
  "form-action 'self'",
].join("; ");

const EXPECTED_HEADERS: { key: string; value: string }[] = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: EXPECTED_CSP },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Permissions-Policy",
    value: "geolocation=(self), camera=(), microphone=(), payment=()",
  },
];

const REQUIRED_CSP_DIRECTIVES = [
  "default-src",
  "base-uri",
  "object-src",
  "frame-ancestors",
  "frame-src",
  "script-src",
  "style-src",
  "img-src",
  "font-src",
  "connect-src",
  "worker-src",
  "form-action",
] as const;

function parseCsp(csp: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of csp.split(";").map((s) => s.trim()).filter(Boolean)) {
    const space = part.indexOf(" ");
    if (space === -1) {
      map.set(part, "");
    } else {
      map.set(part.slice(0, space), part.slice(space + 1));
    }
  }
  return map;
}

describe("securityHeaders（R1〜R5・R7）", () => {
  it("SECURITY_HEADERS が設計の期待リテラルと全件一致する", () => {
    expect(SECURITY_HEADERS).toEqual(EXPECTED_HEADERS);
    expect(contentSecurityPolicy()).toBe(EXPECTED_CSP);
  });

  it("CSP のディレクティブ集合と各値が閉じた一覧と一致する（R7）", () => {
    const actual = parseCsp(contentSecurityPolicy());
    const expected = parseCsp(EXPECTED_CSP);
    expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
    expect([...actual.keys()].sort()).toEqual(
      [...REQUIRED_CSP_DIRECTIVES].sort(),
    );
    for (const [dir, value] of expected) {
      expect(actual.get(dir)).toBe(value);
    }
  });

  it("クリックジャッキング防止トークンを含む（R1・R2）", () => {
    const xfo = SECURITY_HEADERS.find((h) => h.key === "X-Frame-Options");
    const csp = SECURITY_HEADERS.find(
      (h) => h.key === "Content-Security-Policy",
    );
    expect(xfo?.value).toBe("DENY");
    expect(csp?.value).toContain("frame-ancestors 'none'");
  });

  it("Referrer / XCTO / Permissions-Policy が設計どおり（R4）", () => {
    const map = Object.fromEntries(
      SECURITY_HEADERS.map((h) => [h.key, h.value]),
    );
    expect(map["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(map["X-Content-Type-Options"]).toBe("nosniff");
    expect(map["Permissions-Policy"]).toBe(
      "geolocation=(self), camera=(), microphone=(), payment=()",
    );
  });
});
