import { runOncePerUser } from "@/lib/storage/core";

const MIGRATION_MARKER_SUFFIX = "_date-key-migrated";

type DateKeyMigrator = () => number;

const dateKeyMigrators: DateKeyMigrator[] = [];

/**
 * 機能側が移行処理を渡す。
 *
 * lib は features を import しない。登録が無い状態で成功扱いにすると、
 * 完了マーカーだけが残り、以後のログインで移行が永久に飛ばされる。
 */
export const registerDateKeyMigrator = (migrator: DateKeyMigrator): void => {
  dateKeyMigrators.push(migrator);
};

/**
 * UTC 基準で保存されていた日付キーを、正しい JST 日付へ移す。
 *
 * 片方が例外を投げても、もう片方は実行する。1 つのデータの不整合で
 * 別の機能の移行まで止めないため。
 *
 * 登録が無ければ false を返し、完了マーカーは書かせない。
 *
 * @returns すべて成功したか
 */
export const migrateDateKeys = (): boolean => {
  if (dateKeyMigrators.length === 0) {
    return false;
  }

  let succeeded = true;

  for (const migrate of dateKeyMigrators) {
    try {
      migrate();
    } catch {
      succeeded = false;
    }
  }

  return succeeded;
};

/**
 * ログイン直後に 1 度だけ移行する。
 *
 * 手元のデータを直すのは 1 度で足りる。失敗した回は完了として記録せず、
 * 次回もう一度試す。登録前に呼ばれた場合もマーカーは書かない。
 *
 * クラウドから復元したデータには誤った日付キーが残っているため、
 * そちらは saveSyncDataToLocal が migrateDateKeys を直接呼ぶ。
 */
export const runDateKeyMigrationOnce = (uid: string): void => {
  runOncePerUser(uid, MIGRATION_MARKER_SUFFIX, migrateDateKeys);
};
