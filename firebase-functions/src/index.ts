import { setGlobalOptions } from "firebase-functions/options";
import { initializeFirebase } from "./firebase-init";
import { syncRoutines as createSyncRoutines } from "./sync";
import { cleanupNotifications as createCleanupNotifications } from "./notificationCleanup";
import { onBugReportCreated as createOnBugReportCreated } from "./bugReport/onBugReportCreated";
import { agentApi as createAgentApi } from "./agentApi/agentApi";
import { identifyWorkoutExercise as createIdentifyWorkoutExercise } from "./workoutPhoto/identifyWorkoutExercise";

import { scanBudgetReceipt as createScanBudgetReceipt } from "./budgetReceipt/scanBudgetReceipt";

const db = initializeFirebase();

setGlobalOptions({ maxInstances: 10 });

// 各関数をエクスポート
export const syncRoutines = createSyncRoutines(db);
// checkNotifications はプッシュ通知未使用のため未エクスポート（Scheduler 停止済み）
export const cleanupNotifications = createCleanupNotifications(db);
export const onBugReportCreated = createOnBugReportCreated(db);
export const agentApi = createAgentApi(db);
export const scanBudgetReceipt = createScanBudgetReceipt(db);
export const identifyWorkoutExercise = createIdentifyWorkoutExercise(db);
// 画像系関数（submitBugReportWithImages・cleanupExpiredBugReportImages・cleanupLateBugReportImage）は Storage バケット未整備のため未エクスポート（デプロイ時のリージョン解決失敗を避ける）。
// 戻すときは Web の NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true と合わせる。手順は docs/02-development/bug-report-secrets-config.md の「切り替え」。
