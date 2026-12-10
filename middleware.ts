import { NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { neonAuthMiddleware } from "@neon/auth/next/server";
import { routing } from "./i18n/routing";

// Create the intl middleware
const intlMiddleware = createMiddleware(routing);

// Custom middleware wrapper
export default async function middleware(request) {
  const response = await intlMiddleware(request);

  // Add security headers
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );

  // Add HSTS for HTTPS
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  // Get locale from the request (after intl middleware processing)
  const pathname = request.nextUrl.pathname;
  const locale = pathname.split("/")[1] || "fr"; // Default to 'fr'

  const isAdminRoute =
    pathname.startsWith(`/${locale}/admin`) &&
    pathname !== `/${locale}/admin/login` &&
    pathname !== `/${locale}/admin/signup`;
  if (isAdminRoute) {
    try {
      const baseUrl = process.env.NEON_AUTH_BASE_URL;
      const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;
      if (!baseUrl || !cookieSecret) {
        throw new Error("Neon Auth middleware configuration is missing.");
      }

      const authResponse = await neonAuthMiddleware({
        baseUrl,
        cookies: { secret: cookieSecret },
        loginUrl: `/${locale}/admin/login`,
      })(request);
      const redirectLocation = authResponse.headers.get("location");
      if (redirectLocation) {
        authResponse.headers.set("X-Frame-Options", "DENY");
        authResponse.headers.set("X-Content-Type-Options", "nosniff");
        authResponse.headers.set(
          "Referrer-Policy",
          "strict-origin-when-cross-origin",
        );
        return authResponse;
      }
      for (const cookie of authResponse.cookies.getAll()) {
        response.cookies.set(cookie);
      }
    } catch (error) {
      console.error("Middleware auth error:", error);
      const loginUrl = new URL(
        `/${locale}/admin/login?error=auth_error`,
        request.url,
      );
      return NextResponse.redirect(loginUrl);
    }
  }

  // Rate limiting for API routes (basic implementation)
  if (pathname.startsWith("/api/")) {
    // Simple rate limiting based on IP
    const clientIP =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown";

    // You could implement more sophisticated rate limiting here
    // For now, just log the request
    console.log(`API request from ${clientIP} to ${pathname}`);
  }

  return response;
}

export const config = {
  // Match all pathnames except for
  // - … if they start with `/api`, `/trpc`, `/_next` or `/_vercel`
  // - … the ones containing a dot (e.g. `favicon.ico`)
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
