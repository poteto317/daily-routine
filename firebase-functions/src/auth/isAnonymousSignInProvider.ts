/** Callable の ID トークン向け。sign_in_provider が anonymous なら真。 */
export const isAnonymousSignInProvider = (
  signInProvider: string | undefined,
): boolean => signInProvider === "anonymous";
