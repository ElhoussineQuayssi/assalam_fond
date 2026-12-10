import { NextResponse } from "next/server";
import {
  createMessage,
  getAllMessages,
} from "@/controllers/messagesController";
import { requireAdminAuth } from "@/lib/auth";

export async function GET(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const data = await getAllMessages();
    return NextResponse.json(data);
  } catch (error) {
    console.error("API Route - Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const result = await createMessage(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
