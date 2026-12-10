import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { getNeonAuth } from "@/lib/auth/server";

async function getCurrentAuthContext() {
  const { data: session, error: sessionError } =
    await getNeonAuth().getSession();

  if (sessionError) {
    console.error("Neon Auth session lookup failed:", sessionError);
    throw new Error("Unable to verify the current session.");
  }

  if (!session?.user?.id) return { session: null, admin: null };

  const sql = getDatabase();
  const admins = await sql`
    SELECT id, name, email, role
    FROM admins
    WHERE id = ${session.user.id}
    LIMIT 1
  `;

  return { session, admin: admins[0] || null };
}

export async function requireAdminAuth(_request, requiredRole = "admin") {
  try {
    const { session, admin } = await getCurrentAuthContext();

    if (!session) return { error: "Authentication required", status: 401 };
    if (!admin) return { error: "Admin access required", status: 403 };

    if (requiredRole === "super_admin" && admin.role !== "super_admin") {
      return { error: "Super admin access required", status: 403 };
    }

    return { user: admin };
  } catch (error) {
    console.error("Authentication check failed:", error);
    return { error: "Authentication check failed", status: 500 };
  }
}

export async function getAdminSession() {
  const { admin } = await getCurrentAuthContext();
  return admin;
}

export function withAdminAuth(handler, requiredRole = "admin") {
  return async (request, context) => {
    const auth = await requireAdminAuth(request, requiredRole);
    if (auth.error) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status },
      );
    }

    return handler(request, context, auth.user);
  };
}
