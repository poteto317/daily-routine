import type { User } from "firebase/auth";

export type LocalAuthSnapshot = {
  uid: string;
  email: string | null;
  isAnonymous: boolean;
};

export const buildLocalAuthUser = (snapshot: LocalAuthSnapshot): User => {
  return {
    uid: snapshot.uid,
    email: snapshot.email,
    isAnonymous: snapshot.isAnonymous,
    displayName: snapshot.email,
    emailVerified: !snapshot.isAnonymous,
    phoneNumber: null,
    photoURL: null,
    providerId: "local",
    tenantId: null,
    delete: async () => undefined,
    getIdToken: async () => "local-dev-token",
    getIdTokenResult: async () => ({
      token: "local-dev-token",
      signInProvider: "custom",
      signInSecondFactor: null,
      authTime: new Date(0).toISOString(),
      issuedAtTime: new Date(0).toISOString(),
      expirationTime: new Date(8640000000000000).toISOString(),
      claims: {},
    }),
    reload: async () => undefined,
    toJSON: () => snapshot,
    providerData: [],
    metadata: {
      creationTime: new Date(0).toISOString(),
      lastSignInTime: new Date(0).toISOString(),
    },
    refreshToken: "local-dev-refresh-token",
  } as User;
};
