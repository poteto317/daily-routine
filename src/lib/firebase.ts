import { initializeFirebaseIfConfigured } from "./firebase-modules/initialize";
import { isFirebaseConfigured } from "./firebase-modules/config";
import { FirebaseError } from "./firebase-modules/error";
import { getFirebaseState } from "./firebase-modules/state";
import {
  deleteFCMToken,
  getFCMToken,
  onForegroundMessage,
} from "./firebase-modules/messaging";
import { getOrCreateUser, getAuthInstance } from "./firebase-modules/auth";
import { getFirestoreInstance } from "./firebase-modules/firestore";
import { getStorageInstance } from "./firebase-modules/storage";
import {
  initializeAppCheckIfBrowser,
  isAppCheckReady,
} from "./firebase-modules/appCheck";

initializeFirebaseIfConfigured();

export {
  FirebaseError,
  isFirebaseConfigured,
  deleteFCMToken,
  getFCMToken,
  onForegroundMessage,
  getOrCreateUser,
  getFirestoreInstance,
  getStorageInstance,
  getAuthInstance,
  isAppCheckReady,
  initializeAppCheckIfBrowser,
};

export const app = getFirebaseState().app;
