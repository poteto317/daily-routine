import {
  SECURITY_HEADERS,
  WORKER_CONTENT_SECURITY_POLICY,
  buildContentSecurityPolicy,
} from "../securityHeaders";

const CONNECT_SRC =
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net wss://*.firebaseio.com https://api.open-meteo.com https://nominatim.openstreetmap.org https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com";

const SHARED_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'self' https://*.firebaseapp.com https://*.google.com https://apis.google.com",
];

const TAIL_DIRECTIVES = [
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  CONNECT_SRC,
  "worker-src 'self' blob:",
  "form-action 'self'",
];

/** 設計の期待リテラル（被テストモジュールを正本にしない） */
const expectedDocumentCsp = (
  nonce: string,
  allowUnsafeEval: boolean,
): string => {
  const scriptSrc = allowUnsafeEval
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  return [...SHARED_DIRECTIVES, scriptSrc, ...TAIL_DIRECTIVES]
    .join("; ")
    .replace(CONNECT_SRC, CONNECT_SRC + " https://www.google.com/recaptcha/");
};

const EXPECTED_WORKER_CSP = [
  ...SHARED_DIRECTIVES,
  "script-src 'self' https://www.gstatic.com",
  ...TAIL_DIRECTIVES,
].join("; ");

const EXPECTED_HEADERS: { key: string; value: string }[] = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Permissions-Policy",
    value: "geolocation=(self), camera=(self), microphone=(), payment=()",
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
  for (const part of csp
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const space = part.indexOf(" ");
    if (space === -1) {
      map.set(part, "");
    } else {
      map.set(part.slice(0, space), part.slice(space + 1));
    }
  }
  return map;
}

describe("securityHeaders（#78）", () => {
  it("文書用 CSP が nonce 付きの期待リテラルと完全一致する", () => {
    expect(
      buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false }),
    ).toBe(expectedDocumentCsp("TESTNONCE", false));
  });

  it("allowUnsafeEval のときだけ script-src の末尾に unsafe-eval が付く", () => {
    expect(
      buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: true }),
    ).toBe(expectedDocumentCsp("TESTNONCE", true));
  });

  it("ワーカー用 CSP が期待リテラルと完全一致する", () => {
    expect(WORKER_CONTENT_SECURITY_POLICY).toBe(EXPECTED_WORKER_CSP);
  });

  it("文書用とワーカー用のディレクティブ集合と各値が閉じた一覧と一致する", () => {
    for (const csp of [
      expectedDocumentCsp("TESTNONCE", false),
      EXPECTED_WORKER_CSP,
    ]) {
      const actual = parseCsp(csp);
      expect([...actual.keys()].sort()).toEqual(
        [...REQUIRED_CSP_DIRECTIVES].sort(),
      );
    }
    const documentPolicy = parseCsp(
      buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false }),
    );
    const expectedDocument = parseCsp(expectedDocumentCsp("TESTNONCE", false));
    for (const [dir, value] of expectedDocument) {
      expect(documentPolicy.get(dir)).toBe(value);
    }
    const workerPolicy = parseCsp(WORKER_CONTENT_SECURITY_POLICY);
    const expectedWorker = parseCsp(EXPECTED_WORKER_CSP);
    for (const [dir, value] of expectedWorker) {
      expect(workerPolicy.get(dir)).toBe(value);
    }
  });

  it("script-src の unsafe とホストを、style-src と分けて固定する", () => {
    const documentScript = parseCsp(
      buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false }),
    ).get("script-src");
    const workerScript = parseCsp(WORKER_CONTENT_SECURITY_POLICY).get(
      "script-src",
    );
    expect(documentScript).toBe("'self' 'nonce-TESTNONCE' 'strict-dynamic'");
    expect(documentScript).not.toContain("unsafe-inline");
    expect(documentScript).not.toContain("unsafe-eval");
    expect(documentScript).not.toContain("gstatic");
    expect(workerScript).toBe("'self' https://www.gstatic.com");
    expect(workerScript).not.toContain("unsafe-inline");
    expect(workerScript).not.toContain("unsafe-eval");
    expect(workerScript).not.toContain("nonce-");
    expect(
      parseCsp(
        buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false }),
      ).get("style-src"),
    ).toBe("'self' 'unsafe-inline'");
    expect(parseCsp(WORKER_CONTENT_SECURITY_POLICY).get("style-src")).toBe(
      "'self' 'unsafe-inline'",
    );
  });

  it("nonce を変えると script-src の nonce だけが変わる", () => {
    const first = parseCsp(
      buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false }),
    );
    const second = parseCsp(
      buildContentSecurityPolicy("OTHER", { allowUnsafeEval: false }),
    );
    expect(second.get("script-src")).toBe(
      "'self' 'nonce-OTHER' 'strict-dynamic'",
    );
    for (const dir of REQUIRED_CSP_DIRECTIVES) {
      if (dir === "script-src") continue;
      expect(second.get(dir)).toBe(first.get(dir));
    }
  });

  it("SECURITY_HEADERS は CSP を含まず、残る 4 ヘッダーと全件一致する", () => {
    expect(SECURITY_HEADERS).toEqual(EXPECTED_HEADERS);
    expect(
      SECURITY_HEADERS.some(
        (header) => header.key === "Content-Security-Policy",
      ),
    ).toBe(false);
    expect(
      SECURITY_HEADERS.find((header) => header.key === "X-Frame-Options")
        ?.value,
    ).toBe("DENY");
    expect(
      buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false }),
    ).toContain("frame-ancestors 'none'");
    expect(WORKER_CONTENT_SECURITY_POLICY).toContain("frame-ancestors 'none'");
  });
});
