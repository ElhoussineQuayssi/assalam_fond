import { NextResponse } from "next/server";
import {
  deleteComment,
  getCommentById,
  updateComment,
} from "@/controllers/commentsController";
import { requireAdminAuth } from "@/lib/auth";

export async function GET(request, { params }) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await params;
    const data = await getCommentById(id);
    return NextResponse.json(data);
  } catch (error) {
    const status = error.message === "Comment not found" ? 404 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}

export async function PUT(request, { params }) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const data = await updateComment(id, body);
    return NextResponse.json(data);
  } catch (error) {
    const status = error.message === "Comment not found" ? 404 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}

export async function DELETE(request, { params }) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await params;
    await deleteComment(id);
    return NextResponse.json({ message: "Comment deleted successfully" });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
