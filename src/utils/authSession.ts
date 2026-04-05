import { SignJWT, jwtVerify } from 'jose';
import type { UserData } from '../types/auth';

const SECRET = new TextEncoder().encode(
  import.meta.env.VITE_JWT_SECRET || 'wubble-studio-hackathon-2026-secret-key'
);

export interface SessionPayload {
  user: UserData;
  apiKey: string;
}

/**
 * Creates a signed JWT containing the user's session data.
 */
export async function createSessionToken(userData: UserData, apiKey: string): Promise<string> {
  const jwt = await new SignJWT({ user: userData, apiKey })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .sign(SECRET);
  return jwt;
}

/**
 * Verifies and decodes a session token.
 */
export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as SessionPayload;
  } catch (error) {
    console.error('Invalid session token:', error);
    return null;
  }
}
