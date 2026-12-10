import { NextResponse } from "next/server";
import {
  deleteBlogPost,
  getBlogPostById,
  updateBlogPost,
} from "@/controllers/blogPostsController";
import { getAdminSession, requireAdminAuth } from "@/lib/auth";

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const admin = await getAdminSession();
    const data = await getBlogPostById(id, { publishedOnly: !admin });
    return NextResponse.json(data);
  } catch (error) {
    const status = error.message === "Blog post not found" ? 404 : 500;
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
    const data = await updateBlogPost(id, body);
    return NextResponse.json(data);
  } catch (error) {
    const status = error.message === "Blog post not found" ? 404 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}

export async function DELETE(_request, { params }) {
  const auth = await requireAdminAuth(_request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await params;
    await deleteBlogPost(id);
    return NextResponse.json({ message: "Blog post deleted successfully" });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
