import { NextResponse } from "next/server";
import {
  getBlogPostWithTranslations,
  saveBlogTranslations,
} from "@/controllers/blogPostsController";
import { requireAdminAuth } from "@/lib/auth";

export async function GET(request, { params }) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id } = await params;
    const data = await getBlogPostWithTranslations(id);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error in translations API:", error);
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
    await getBlogPostWithTranslations(id);
    const data = await saveBlogTranslations(id, body);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error saving blog translations:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
