import { createHmac, timingSafeEqual, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

// ── Types ──────────────────────────────────────────────────────────────
export type SystemRole = "admin" | "accountant" | "clerk" | "viewer";

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  role: SystemRole;
}

// ── Session Cookie Helpers ─────────────────────────────────────────────
const SESSION_COOKIE = "__session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 5; // 5 days in seconds

// Session secret — must be set in production via SESSION_SECRET env var
const SESSION_SECRET = (() => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be set in production");
  }
  // Development-only fallback — generates fresh secret per process start
  return randomBytes(32).toString("hex");
})();

interface SessionPayload {
  uid: string;
  exp: number; // Unix timestamp
}

function sign(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verify(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;

  const expected = createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

  const payload: SessionPayload = JSON.parse(
    Buffer.from(data, "base64url").toString()
  );
  if (Date.now() / 1000 > payload.exp) return null;

  return payload;
}

/**
 * Create a signed session token for a user.
 */
export function createSessionToken(uid: string): string {
  return sign({ uid, exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE });
}

/**
 * Verify the session cookie and return the authenticated user.
 * Returns null if cookie is missing, expired, or invalid.
 */
export async function verifySession(
  request?: NextRequest
): Promise<AuthUser | null> {
  try {
    let sessionCookie: string | undefined;

    if (request) {
      sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;
    } else {
      const jar = await cookies();
      sessionCookie = jar.get(SESSION_COOKIE)?.value;
    }

    if (!sessionCookie) return null;

    const payload = verify(sessionCookie);
    if (!payload) return null;

    const user = await prisma.user.findUnique({ where: { id: payload.uid } });
    if (!user || !user.isActive) return null;

    return {
      uid: user.id,
      email: user.email,
      displayName: user.displayName || user.email,
      role: (user.role as SystemRole) || "viewer",
    };
  } catch {
    return null;
  }
}

/**
 * Require authentication — returns AuthUser or 401 response.
 */
export async function requireAuth(
  request: NextRequest
): Promise<AuthUser | NextResponse> {
  const user = await verifySession(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return user;
}

/**
 * Require specific role(s) — returns AuthUser or 403 response.
 */
export async function requireRole(
  request: NextRequest,
  allowedRoles: SystemRole[]
): Promise<AuthUser | NextResponse> {
  const result = await requireAuth(request);
  if (result instanceof NextResponse) return result;

  if (!allowedRoles.includes(result.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return result;
}

/**
 * Helper to check if requireAuth/requireRole returned an error response.
 */
export function isAuthError(
  result: AuthUser | NextResponse
): result is NextResponse {
  return result instanceof NextResponse;
}

/**
 * Set session cookie on a response.
 */
export function setSessionCookie(
  response: NextResponse,
  sessionToken: string
): NextResponse {
  response.cookies.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}

/**
 * Clear session cookie on a response.
 */
export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
