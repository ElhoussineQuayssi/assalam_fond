import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";

export async function GET(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ admin: auth.user });
}
