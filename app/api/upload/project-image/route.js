import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import {
  CloudinaryOperationError,
  createUploadSignature,
} from "@/utils/cloudinary/server";

export async function POST(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const signature = await createUploadSignature({
      bucket: body.bucket,
      projectId: body.project_id,
      fileSize: body.file_size,
      contentType: body.content_type,
    });

    return NextResponse.json(signature);
  } catch (error) {
    console.error("Cloudinary upload signing error:", error);
    const status =
      error instanceof CloudinaryOperationError ? error.status : 500;
    return NextResponse.json(
      { error: error.message || "Failed to sign Cloudinary upload" },
      { status },
    );
  }
}
