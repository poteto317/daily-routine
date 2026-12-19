// 共通の初期化を先に実行し、ログイン画面の依存から Firestore SDK を外す。
import "./firebase";
export { getFirestoreInstance } from "./firebase-modules/firestore";
