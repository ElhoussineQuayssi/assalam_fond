import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import {
  CloudinaryOperationError,
  deleteCloudinaryImageForUrl,
  getProjectAssetFolder,
  getProjectRecord,
  verifyUploadedAsset,
} from "@/utils/cloudinary/server";
import { createClient } from "@/utils/supabase/client";

const supabase = createClient();

async function getProjectId(params) {
  const { id } = await params;
  if (!id) throw new CloudinaryOperationError("Project ID is required.");
  return id;
}

export async function PUT(request, { params }) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const id = await getProjectId(params);
    const body = await request.json();
    const project = await getProjectRecord(id);
    const assetFolder = await getProjectAssetFolder(project);
    const asset = await verifyUploadedAsset(body.public_id, assetFolder);
    const { data, error } = await supabase
      .from("projects")
      .update({ image: asset.secure_url })
      .eq("id", id)
      .select("id, image")
      .single();

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    console.error("Project cover save error:", error);
    const status =
      error instanceof CloudinaryOperationError ? error.status : 500;
    return NextResponse.json(
      { error: error.message || "Failed to save project cover" },
      { status },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const id = await getProjectId(params);
    const project = await getProjectRecord(id);
    if (project.image) {
      await deleteCloudinaryImageForUrl(project.image);
    }

    const { error } = await supabase
      .from("projects")
      .update({ image: "" })
      .eq("id", id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Project cover deletion error:", error);
    const status =
      error instanceof CloudinaryOperationError ? error.status : 500;
    return NextResponse.json(
      { error: error.message || "Failed to remove project cover" },
      { status },
    );
  }
}
