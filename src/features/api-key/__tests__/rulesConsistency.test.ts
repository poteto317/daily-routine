import fs from "fs";
import path from "path";
import {
  API_KEY_EXPIRES_AT_MAX_MS,
  API_KEY_TTL_MS,
} from "../apiKeyTtl";

const EXPECTED_API_KEYS_BLOCK = `match /apiKeys/{keyHash} {
      allow create: if request.auth != null
        && keyHash.matches('^[0-9a-f]{64}$')
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.createdAt == request.time
        && request.resource.data.expiresAt is timestamp
        && request.resource.data.expiresAt > request.time
        && request.resource.data.expiresAt <= request.time + duration.value(91, 'd')
        && request.resource.data.keys().hasOnly(["uid", "createdAt", "expiresAt"]);
      allow read, delete: if request.auth != null
        && resource.data.uid == request.auth.uid;
      allow update: if false;
    }`;

describe("apiKeys rulesConsistency", () => {
  const rulesPath = path.resolve(__dirname, "../../../../firestore.rules");
  const rules = fs.readFileSync(rulesPath, "utf8");

  const apiKeysMatch = rules.match(
    /match \/apiKeys\/\{keyHash\} \{[\s\S]*?\n    \}/,
  )?.[0];

  it("apiKeys ブロックが期待文字列と完全一致する", () => {
    expect(apiKeysMatch).toBe(EXPECTED_API_KEYS_BLOCK);
  });

  it("duration.value の日数をパースし TTL 未満を固定する", () => {
    const days = Number(
      apiKeysMatch!.match(/duration\.value\((\d+),\s*'d'\)/)?.[1],
    );
    expect(days).toBe(91);
    expect(API_KEY_TTL_MS).toBeLessThan(days * 24 * 60 * 60 * 1000);
    expect(API_KEY_EXPIRES_AT_MAX_MS).toBe(days * 24 * 60 * 60 * 1000);
  });
});
