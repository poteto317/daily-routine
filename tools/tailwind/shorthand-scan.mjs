import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

import {
  classAttributeRegex,
  classReplacements,
  targetExtensions,
} from "./shorthand-config.mjs";
import { getLineNumber, rewriteClassToken } from "./shorthand-utils.mjs";

const collectTargetFiles = (dirPath, files) => {
  const entries = readdirSync(dirPath);

  for (const entry of entries) {
    const absolutePath = join(dirPath, entry);
    const stats = statSync(absolutePath);

    if (stats.isDirectory()) {
      collectTargetFiles(absolutePath, files);
      continue;
    }

    if (targetExtensions.has(extname(absolutePath))) {
      files.push(absolutePath);
    }
  }
};

export const rewriteShorthand = (source, filePath) => {
  const issues = [];
  const nextSource = source.replace(
    classAttributeRegex,
    (fullMatch, open, classList, close, index) => {
      let line;
      const tokens = classList
        .split(/\s+/)
        .filter(Boolean)
        .map((before) => {
          const after = rewriteClassToken(before, classReplacements);
          if (before !== after) {
            line ??= getLineNumber(source, index);
            issues.push({ filePath, line, before, after });
          }
          return after;
        });
      return line === undefined
        ? fullMatch
        : `${open}${tokens.join(" ")}${close}`;
    },
  );
  return { nextSource, issues };
};

export const scanTailwindShorthand = ({ rootDir, targetDir, shouldFix }) => {
  const files = [];
  const issues = [];

  collectTargetFiles(targetDir, files);

  for (const filePath of files) {
    const source = readFileSync(filePath, "utf-8");
    const { nextSource, issues: fileIssues } = rewriteShorthand(
      source,
      filePath,
    );
    issues.push(...fileIssues);
    if (shouldFix && source !== nextSource) {
      writeFileSync(filePath, nextSource, "utf-8");
    }
  }

  return { issues, rootDir };
};
