import type { Config } from "jest";

/**
 * firebase-functions/src のうち、テストで確かめる処理を持たない（型の宣言と、ほかのモジュールの再エクスポートだけの）ファイル。
 * coverageProvider が v8 なので、テストが読み込まないファイルは 0% と数えられ、本当の未テストの箇所が埋もれる。そのため集計から外す。
 * 名前（types.ts・index.ts）では決められない（処理を持つ index.ts や、types.ts 以外の型だけのファイルがある）ので、パスで書く。
 * 一覧と実際のファイルのずれは src/__tests__/jestCoverageConfig.contract.test.ts が確かめる。
 */
export const FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE = [
  "firebase-functions/src/agentApi/handlerDeps.ts",
  "firebase-functions/src/agentApi/operations/expenses/expenseTypes.ts",
  "firebase-functions/src/agentApi/operations/expenses/index.ts",
  "firebase-functions/src/agentApi/operations/journal/index.ts",
  "firebase-functions/src/agentApi/operations/journal/journalTypes.ts",
  "firebase-functions/src/agentApi/operations/types.ts",
  "firebase-functions/src/agentApi/operations/workout/index.ts",
  "firebase-functions/src/agentApi/operations/workout/workoutRecordCommands.ts",
  "firebase-functions/src/agentApi/validation/index.ts",
  "firebase-functions/src/bugReport/types.ts",
  "firebase-functions/src/cleanup-helpers/index.ts",
  "firebase-functions/src/date-utils/index.ts",
  "firebase-functions/src/date-utils/types.ts",
  "firebase-functions/src/notification-helpers/index.ts",
  "firebase-functions/src/notification-helpers/types.ts",
  "firebase-functions/src/sync-helpers/index.ts",
  "firebase-functions/src/types.ts",
];

const config: Config = {
  coverageProvider: "v8",
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testTimeout: 15000,
  openHandlesTimeout: 500,
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  transform: {
    "^.+\\.(ts|tsx)$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.test.json",
      },
    ],
    // transform のキーは OS の区切り文字のままのパスと照合されるので、「/」と「\」の両方に一致させる
    "(src[/\\\\]service-worker|tools)[/\\\\].+\\.js$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.test.json",
      },
    ],
    // ESM のみで配布される依存を CommonJS に変換して読み込む
    "node_modules[/\\\\](react-chartjs-2|image-dimensions)[/\\\\].+\\.js$": [
      "ts-jest",
      {
        tsconfig: "<rootDir>/tsconfig.test.json",
      },
    ],
  },
  transformIgnorePatterns: [
    "/node_modules/(?!(react-chartjs-2|image-dimensions)/)",
  ],
  testMatch: [
    "**/__tests__/**/*.test.[jt]s?(x)",
    "**/?(*.)+(spec|test).[jt]s?(x)",
  ],
  testPathIgnorePatterns: [
    "/node_modules/",
    "/firebase-functions/lib/",
    "/e2e/",
    "/\\.worktrees/",
  ],
  collectCoverageFrom: [
    "src/**/*.{js,jsx,ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.stories.tsx",
    "!src/app/**",
    "firebase-functions/src/**/*.ts",
    // __tests__ にはテストではない補助のファイル（fakeFirestore.ts など）がある
    "!firebase-functions/src/**/__tests__/**",
    ...FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE.map((file) => `!${file}`),
  ],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx"],
};

export default config;
