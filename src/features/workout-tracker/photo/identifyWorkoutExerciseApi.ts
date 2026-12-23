import { getFunctions, httpsCallable } from "firebase/functions";
import { getAuthInstance } from "@/lib/firebase";

const MAX_EXERCISES = 200;
const MAX_NAME_LENGTH = 200;

type IdentifyRequest = {
  image: string;
  exercises: { id: string; name: string }[];
};

/**
 * 写真と種目の一覧を送り、当てはまる種目の id を確度の高い順で受け取る。
 * SDK の timeout は待つのをやめるだけなので、送信を止めるには signal を中止する。
 */
export const requestWorkoutExerciseIds = async (
  image: string,
  exercises: IdentifyRequest["exercises"],
  signal: AbortSignal,
): Promise<string[]> => {
  const functions = getFunctions(getAuthInstance().app, "asia-northeast1");
  const identify = httpsCallable<IdentifyRequest, { exerciseIds: string[] }>(
    functions,
    "identifyWorkoutExercise",
    { timeout: 70_000, signal },
  );
  const { data } = await identify({
    image,
    exercises: exercises.slice(0, MAX_EXERCISES).map(({ id, name }) => ({
      id,
      name: name.slice(0, MAX_NAME_LENGTH),
    })),
  });
  return data.exerciseIds;
};
