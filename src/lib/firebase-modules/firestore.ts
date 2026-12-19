import { FirebaseError } from "./error";
import { getFirestore } from "firebase/firestore";
import { getFirebaseState, setFirebaseState } from "./state";
import texts from "../locales/ja.json";

export const getFirestoreInstance = () => {
  const { app, firestore } = getFirebaseState();
  if (firestore) return firestore;
  if (!app || typeof window === "undefined") {
    throw new FirebaseError(
      texts.firebaseFirestore.notInitialized,
      "firestore-not-available",
    );
  }

  const instance = getFirestore(app);
  setFirebaseState({ firestore: instance });
  return instance;
};
