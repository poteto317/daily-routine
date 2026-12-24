import { pathToFileURL } from "node:url";

export const isDirectRun = (moduleUrl, entry = process.argv[1]) =>
  Boolean(entry) && moduleUrl === pathToFileURL(entry).href;
