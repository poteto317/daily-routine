import type { Firestore } from "../../adminSdk";
type Data = Record<string, unknown>;
type Direction = "asc" | "desc";

type FakeRef = {
  path: string;
  id: string;
  collection: (name: string) => FakeCollection;
  get: () => Promise<{ exists: boolean; data: () => Data | undefined }>;
  update: (first: unknown, ...rest: unknown[]) => Promise<void>;
};
type FakeCollection = {
  path: string;
  doc: (id?: string) => FakeRef;
  orderBy: (field: string, direction: Direction) => FakeQuery;
};
type FakeQuery = {
  path: string;
  field: string;
  direction: Direction;
  /** select() で指定したフィールド。未指定なら全フィールド */
  fields?: string[];
  select: (...fields: string[]) => FakeQuery;
};
type FieldUpdate = { segments: string[]; value: unknown };
type PendingWrite =
  | { type: "set"; path: string; data: Data }
  | { type: "update"; path: string; updates: FieldUpdate[] }
  | { type: "delete"; path: string };

export type FakeRead = {
  kind: "get" | "getAll" | "query";
  path: string;
  fieldMask?: string[];
  select?: string[];
  bytes: number;
};

export type FakeWrite = {
  type: "set" | "update" | "delete";
  path: string;
  fieldCount: number;
  bytes: number;
};

/** 差し込む処理に渡す、通信にあたる操作。transactionGet と commit はトランザクションの中 */
export type FakeOperation = {
  kind: "get" | "getAll" | "update" | "transactionGet" | "commit";
  /** 対象の文書やクエリのパス。commit では書き込む先頭の文書 */
  path: string;
};

type FakeFirestoreOptions = {
  /** 操作の前に呼ぶ。待たせる・投げることで、遅れ・停止・失敗を作る */
  before?: (operation: FakeOperation) => Promise<void> | void;
};

const READ_AFTER_WRITE_MESSAGE =
  "Firestore transactions require all reads to be executed before all writes.";

const isRecord = (value: unknown): value is Data =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFieldPath = (value: unknown): value is { segments: string[] } =>
  typeof value === "object" &&
  value !== null &&
  (value as { constructor?: { name?: string } }).constructor?.name ===
    "FieldPath" &&
  Array.isArray((value as { segments?: unknown }).segments);

const fieldSegments = (field: unknown): string[] => {
  if (typeof field === "string") return field.split(".");
  if (isFieldPath(field)) return [...field.segments];
  throw new Error(`unsupported update field: ${String(field)}`);
};

const parseUpdate = (first: unknown, rest: unknown[]): FieldUpdate[] => {
  if (typeof first === "string" || isFieldPath(first)) {
    const tokens = [first, ...rest];
    const updates: FieldUpdate[] = [];
    for (let index = 0; index < tokens.length; index += 2) {
      updates.push({
        segments: fieldSegments(tokens[index]),
        value: tokens[index + 1],
      });
    }
    return updates;
  }
  if (!isRecord(first)) throw new Error("unsupported update");
  return Object.entries(first).map(([key, value]) => ({
    segments: key.split("."),
    value,
  }));
};

const deepClone = (value: Data): Data => {
  const clone = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(clone);
    if (isRecord(item)) {
      return Object.fromEntries(
        Object.entries(item).map(([key, child]) => [key, clone(child)]),
      );
    }
    return item;
  };
  return clone(value) as Data;
};

const setPath = (target: Data, segments: string[], value: unknown): void => {
  let cursor = target;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const key = segments[index];
    if (!isRecord(cursor[key])) cursor[key] = {};
    cursor = cursor[key] as Data;
  }
  cursor[segments[segments.length - 1]] = value;
};

const applyToExisting = (existing: Data, updates: FieldUpdate[]): Data => {
  if (updates.every((update) => update.segments.length === 1)) {
    return {
      ...existing,
      ...Object.fromEntries(
        updates.map((update) => [update.segments[0], update.value]),
      ),
    };
  }
  const next = deepClone(existing);
  for (const update of updates) setPath(next, update.segments, update.value);
  return next;
};

const jsonBytes = (value: unknown): number =>
  JSON.stringify(value ?? null).length;

const normalizeMask = (mask: unknown): string[] | undefined => {
  if (!Array.isArray(mask)) return undefined;
  return mask.map((field) => {
    if (typeof field === "string") return field;
    if (isFieldPath(field)) return field.segments.join(".");
    return String(field);
  });
};

const splitRead = (args: unknown[]) => {
  const last = args[args.length - 1];
  const hasOptions = isRecord(last) && "fieldMask" in last && !("path" in last);
  const refs = (hasOptions ? args.slice(0, -1) : args) as FakeRef[];
  const fieldMask = hasOptions ? normalizeMask(last.fieldMask) : undefined;
  return { refs, fieldMask };
};

/**
 * 実 SDK の主な制約を再現するフェイク Firestore。
 * - トランザクションの書き込みはコミット時にまとめて反映する（失敗時は何も反映しない）
 * - 書き込み後の読み取りは失敗する
 * - 存在しないドキュメントへの update はコミット時に失敗する（NOT_FOUND）
 * - select() と getAll の fieldMask は指定フィールドだけを返す
 * - update は点パスと FieldPath（data.<k>）のネスト更新に対応する
 */
export const createFakeFirestore = (
  initial: Record<string, Data>,
  { before = () => {} }: FakeFirestoreOptions = {},
) => {
  const store = new Map<string, Data>(Object.entries(initial));
  const reads: FakeRead[] = [];
  const writes: FakeWrite[] = [];
  let autoId = 0;

  const project = (data: Data, fields?: string[]): Data =>
    fields
      ? Object.fromEntries(
          Object.entries(data).filter(([key]) => fields.includes(key)),
        )
      : data;

  const makeRef = (path: string): FakeRef => ({
    path,
    id: path.split("/").pop() as string,
    collection: (name) => makeCollection(`${path}/${name}`),
    get: async () => {
      await before({ kind: "get", path });
      return snapshotFor(path, undefined, "get");
    },
    update: async (first: unknown, ...rest: unknown[]) => {
      await before({ kind: "update", path });
      const existing = store.get(path);
      if (!existing) {
        throw new Error(`NOT_FOUND: No document to update: ${path}`);
      }
      const updates = parseUpdate(first, rest);
      recordWrite({ type: "update", path, updates });
      store.set(path, applyToExisting(existing, updates));
    },
  });

  const makeQuery = (
    path: string,
    field: string,
    direction: Direction,
    fields?: string[],
  ): FakeQuery => ({
    path,
    field,
    direction,
    fields,
    select: (...selected) => makeQuery(path, field, direction, selected),
  });

  const makeCollection = (path: string): FakeCollection => ({
    path,
    doc: (id) => makeRef(`${path}/${id ?? `auto-${++autoId}`}`),
    orderBy: (field, direction) => makeQuery(path, field, direction),
  });

  const queryDocs = (query: FakeQuery) =>
    [...store.entries()]
      .filter(
        ([path]) =>
          path.startsWith(`${query.path}/`) &&
          !path.slice(query.path.length + 1).includes("/"),
      )
      .sort(([, a], [, b]) => {
        const left = a[query.field] as number;
        const right = b[query.field] as number;
        return query.direction === "desc" ? right - left : left - right;
      })
      .map(([path, data]) => ({
        ref: makeRef(path),
        id: path.split("/").pop(),
        data: () => project(data, query.fields),
      }));

  const snapshotFor = (
    path: string,
    fieldMask: string[] | undefined,
    kind: "get" | "getAll",
  ) => {
    const data = store.get(path);
    const projected =
      data === undefined
        ? undefined
        : fieldMask
          ? project(data, fieldMask)
          : data;
    reads.push({
      kind,
      path,
      ...(fieldMask ? { fieldMask } : {}),
      bytes: jsonBytes(projected),
    });
    return {
      exists: data !== undefined,
      data: () => projected,
      ref: makeRef(path),
      id: path.split("/").pop(),
    };
  };

  const readAll = (args: unknown[]) => {
    const { refs, fieldMask } = splitRead(args);
    return refs.map((ref) => snapshotFor(ref.path, fieldMask, "getAll"));
  };

  const recordWrite = (write: PendingWrite): void => {
    if (write.type === "delete") {
      writes.push({
        type: "delete",
        path: write.path,
        fieldCount: 0,
        bytes: 0,
      });
      return;
    }
    if (write.type === "set") {
      writes.push({
        type: "set",
        path: write.path,
        fieldCount: Object.keys(write.data).length,
        bytes: jsonBytes(write.data),
      });
      return;
    }
    writes.push({
      type: "update",
      path: write.path,
      fieldCount: write.updates.length,
      bytes: jsonBytes(
        Object.fromEntries(
          write.updates.map((update) => [
            update.segments.join("."),
            update.value,
          ]),
        ),
      ),
    });
  };

  const applyWrites = (pending: PendingWrite[]): void => {
    const next = new Map(store);
    for (const write of pending) {
      if (write.type === "delete") {
        next.delete(write.path);
      } else if (write.type === "set") {
        next.set(write.path, write.data);
      } else {
        const existing = next.get(write.path);
        if (!existing) {
          throw new Error(`NOT_FOUND: No document to update: ${write.path}`);
        }
        next.set(write.path, applyToExisting(existing, write.updates));
      }
    }
    pending.forEach(recordWrite);
    store.clear();
    next.forEach((data, path) => store.set(path, data));
  };

  const createTransaction = () => {
    const pending: PendingWrite[] = [];
    const transaction = {
      get: async (target: FakeRef | FakeQuery) => {
        if (pending.length > 0) throw new Error(READ_AFTER_WRITE_MESSAGE);
        await before({ kind: "transactionGet", path: target.path });
        if ("field" in target) {
          const docs = queryDocs(target);
          reads.push({
            kind: "query",
            path: target.path,
            ...(target.fields ? { select: target.fields } : {}),
            bytes: jsonBytes(docs.map((doc) => doc.data())),
          });
          return { docs };
        }
        return snapshotFor(target.path, undefined, "get");
      },
      getAll: async (...args: unknown[]) => {
        if (pending.length > 0) throw new Error(READ_AFTER_WRITE_MESSAGE);
        await before({
          kind: "transactionGet",
          path: splitRead(args).refs[0].path,
        });
        return readAll(args);
      },
      update: (ref: FakeRef, first: unknown, ...rest: unknown[]) => {
        pending.push({
          type: "update",
          path: ref.path,
          updates: parseUpdate(first, rest),
        });
      },
      set: (ref: FakeRef, data: Data) => {
        pending.push({ type: "set", path: ref.path, data });
      },
      delete: (ref: FakeRef) => {
        pending.push({ type: "delete", path: ref.path });
      },
    };
    const commit = async () => {
      if (pending.length > 0) {
        await before({ kind: "commit", path: pending[0].path });
      }
      applyWrites(pending);
    };
    return { transaction, commit };
  };

  const db = {
    collection: (name: string) => makeCollection(name),
    getAll: async (...args: unknown[]) => {
      await before({ kind: "getAll", path: splitRead(args).refs[0].path });
      return readAll(args);
    },
    runTransaction: async <T>(
      fn: (
        transaction: ReturnType<typeof createTransaction>["transaction"],
      ) => Promise<T>,
    ): Promise<T> => {
      const { transaction, commit } = createTransaction();
      const result = await fn(transaction);
      await commit();
      return result;
    },
  };

  return {
    db: db as unknown as Firestore,
    get: (path: string) => store.get(path),
    remove: (path: string) => store.delete(path),
    reads,
    writes,
    snapshotsOf: (uid: string) =>
      queryDocs(
        makeQuery(`users/${uid}/syncSnapshots`, "uploadedAt", "desc"),
      ).map((doc) => doc.data()),
  };
};
