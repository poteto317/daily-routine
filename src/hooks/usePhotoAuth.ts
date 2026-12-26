import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getAuthInstance, isFirebaseConfigured } from "@/lib/firebase";

export type PhotoAuthStatus =
  "unavailable" | "loading" | "signed-out" | "signed-in";

/**
 * 写真の判定に使うログイン状態を購読する。
 * generation はログイン状態が変わるたびに増える（同じ利用者に戻った場合も別の値になる）。
 * generationRef は、非同期の処理の後で最新の値を確かめるために使う。
 */
export const usePhotoAuth = () => {
  const generationRef = useRef(0);
  const [auth, setAuth] = useState<{
    status: PhotoAuthStatus;
    uid: string | null;
    generation: number;
  }>({
    status: isFirebaseConfigured ? "loading" : "unavailable",
    generation: 0,
    uid: null,
  });

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return onAuthStateChanged(getAuthInstance(), (user) => {
      generationRef.current += 1;
      setAuth({
        status: user && !user.isAnonymous ? "signed-in" : "signed-out",
        generation: generationRef.current,
        uid: user?.uid ?? null,
      });
    });
  }, []);

  return { ...auth, generationRef };
};
