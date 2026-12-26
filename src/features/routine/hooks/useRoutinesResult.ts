import type {
  RoutineMutationActions,
  RoutineQueryActions,
  UseRoutinesResult,
} from "./routineHookContract";
import type { Routine } from "@/types/routine";

type UseRoutinesResultArgs = {
  mutations: RoutineMutationActions;
  queries: RoutineQueryActions;
  routines: Routine[];
};

export const createUseRoutinesResult = ({
  mutations,
  queries,
  routines,
}: UseRoutinesResultArgs): UseRoutinesResult => {
  return {
    routines,
    ...mutations,
    ...queries,
  };
};
