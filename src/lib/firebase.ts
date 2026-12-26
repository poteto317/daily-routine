import { initializeFirebaseIfConfigured } from "./firebase-modules/initialize";
import { isFirebaseConfigured } from "./firebase-modules/config";
import { FirebaseError } from "./firebase-modules/error";
import { deleteFCMToken, getFCMToken } from "./firebase-modules/messaging";
import { getSignedInUser, getAuthInstance } from "./firebase-modules/auth";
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
  getSignedInUser,
  getAuthInstance,
  isAppCheckReady,
  initializeAppCheckIfBrowser,
};
