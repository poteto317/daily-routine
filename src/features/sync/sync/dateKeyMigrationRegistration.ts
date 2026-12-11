import { migrateMealDateKeys } from "@/features/meal/migrateMealDateKeys";
import { migrateWeightDateKeys } from "@/features/weight-tracker/migrateWeightDateKeys";
import { registerDateKeyMigrator } from "@/lib/dateKeyMigration";

// 以前の migrateDateKeys と同じ順。片方が失敗してももう片方は走る。
registerDateKeyMigrator(migrateWeightDateKeys);
registerDateKeyMigrator(migrateMealDateKeys);
