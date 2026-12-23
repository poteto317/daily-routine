import { initializeFirebaseIfConfigured } from "./firebase-modules/initialize";
import { isFirebaseConfigured } from "./firebase-modules/config";
import { FirebaseError } from "./firebase-modules/error";
import { getFirebaseState } from "./firebase-modules/state";
import {
  deleteFCMToken,
  getFCMToken,
  onForegroundMessage,
} from "./firebase-modules/messaging";
import { getSignedInUser, getAuthInstance } from "./firebase-modules/auth";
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
  getSignedInUser,
  getStorageInstance,
  getAuthInstance,
  isAppCheckReady,
  initializeAppCheckIfBrowser,
};

export const app = getFirebaseState().app;
