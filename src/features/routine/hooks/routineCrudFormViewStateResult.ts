import { pickFields } from "@/lib/pickFields";
import type { Routine } from "@/types/routine";
import type { Dispatch, SetStateAction } from "react";

type RoutineCrudFormViewStateResultArgs = {
  editingRoutine: Routine | undefined;
  setEditingRoutine: Dispatch<SetStateAction<Routine | undefined>>;
  setShowForm: Dispatch<SetStateAction<boolean>>;
  showForm: boolean;
};

export const createRoutineCrudFormViewStateResult = (
  args: RoutineCrudFormViewStateResultArgs,
) =>
  pickFields(
    args,
    "editingRoutine",
    "setEditingRoutine",
    "setShowForm",
    "showForm",
  );
