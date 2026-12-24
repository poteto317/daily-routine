import { pickFields } from "@/lib/pickFields";
import type { RoutineCrudOps } from "../pages/types";
import type { Routine } from "@/types/routine";

type RoutineCrudActionBindingsArgs = {
  ops: RoutineCrudOps;
  editingRoutine: Routine | undefined;
  closeForm: () => void;
  openForm: (routine?: Routine) => void;
  restoreScroll: () => void;
};

export const createRoutineCrudActionBindings = (
  args: RoutineCrudActionBindingsArgs,
) =>
  pickFields(
    args,
    "ops",
    "editingRoutine",
    "closeForm",
    "openForm",
    "restoreScroll",
  );
