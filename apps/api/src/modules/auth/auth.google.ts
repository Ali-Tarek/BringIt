import { OAuth2Client } from "google-auth-library";
import { HttpError } from "../../http/errors.js";

export type GoogleIdentity = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
};

export type GoogleTokenVerifier = (idToken: string) => Promise<GoogleIdentity>;

export function createGoogleTokenVerifier(
  clientId: string,
): GoogleTokenVerifier {
  const client = new OAuth2Client(clientId);
  return async (idToken: string) => {
    try {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email) {
        throw new HttpError(401, "INVALID_GOOGLE_TOKEN");
      }
      return {
        sub: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
        name: payload.name ?? null,
      };
    } catch (error) {
      if (error instanceof HttpError) {
        throw error;
      }
      throw new HttpError(401, "INVALID_GOOGLE_TOKEN");
    }
  };
}
