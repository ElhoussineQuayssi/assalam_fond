import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { requireAdminAuth } from "@/lib/auth";

export async function GET(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const sql = getDatabase();
    const [admin] = await sql`
      SELECT id, name, email, role, onboarding_completed,
        onboarding_step, onboarding_data
      FROM admins
      WHERE id = ${auth.user.id}
      LIMIT 1
    `;
    return NextResponse.json({
      success: true,
      onboarding: {
        completed: admin.onboarding_completed,
        step: admin.onboarding_step,
        data: admin.onboarding_data || {},
        admin: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching onboarding status:", error);
    return NextResponse.json(
      { error: "Failed to fetch onboarding status" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    if (
      body.data !== undefined &&
      (!body.data || typeof body.data !== "object" || Array.isArray(body.data))
    ) {
      return NextResponse.json(
        { error: "Onboarding data must be an object" },
        { status: 400 },
      );
    }
    if (body.completed !== undefined && typeof body.completed !== "boolean") {
      return NextResponse.json(
        { error: "completed must be a boolean" },
        { status: 400 },
      );
    }
    if (
      body.step !== undefined &&
      (!Number.isInteger(body.step) || body.step < 0)
    ) {
      return NextResponse.json(
        { error: "step must be a non-negative integer" },
        { status: 400 },
      );
    }

    const sql = getDatabase();
    const dataUpdate =
      body.data === undefined
        ? sql`onboarding_data`
        : sql`onboarding_data || ${JSON.stringify(body.data)}::jsonb`;
    const [admin] = await sql`
      UPDATE admins
      SET
        onboarding_completed = COALESCE(${body.completed ?? null}, onboarding_completed),
        onboarding_step = COALESCE(${body.step ?? null}, onboarding_step),
        onboarding_data = ${dataUpdate}
      WHERE id = ${auth.user.id}
      RETURNING id, name, email, role, onboarding_completed,
        onboarding_step, onboarding_data
    `;
    if (!admin) {
      return NextResponse.json({ error: "Admin not found" }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      message: "Onboarding status updated successfully",
      onboarding: {
        completed: admin.onboarding_completed,
        step: admin.onboarding_step,
        data: admin.onboarding_data || {},
        admin: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
        },
      },
    });
  } catch (error) {
    console.error("Error updating onboarding status:", error);
    return NextResponse.json(
      { error: "Failed to update onboarding status" },
      { status: 500 },
    );
  }
}
