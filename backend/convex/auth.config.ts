// Clerk issues the tokens (docs/issues/clerk-authentication.md). The issuer is set per deployment:
// npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<clerk frontend api>
declare const process: { env: Record<string, string | undefined> }; // Convex functions can read env vars
export default {
  providers: [{ domain: process.env.CLERK_JWT_ISSUER_DOMAIN!, applicationID: "convex" }],
};
