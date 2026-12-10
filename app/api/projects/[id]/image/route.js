import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import {
  CloudinaryOperationError,
  deleteCloudinaryImageForUrl,
  getProjectAssetFolder,
  getProjectRecord,
  verifyUploadedAsset,
} from "@/utils/cloudinary/server";
import { getDatabase } from "@/lib/db";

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
    const sql = getDatabase();
    const rows = await sql`
      UPDATE projects
      SET image = ${asset.secure_url}, updated_at = now()
      WHERE id = ${id}
      RETURNING id, image
    `;
    if (!rows[0]) throw new CloudinaryOperationError("Project not found.", 404);
    return NextResponse.json(rows[0]);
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

    const sql = getDatabase();
    const rows = await sql`
      UPDATE projects
      SET image = '', updated_at = now()
      WHERE id = ${id}
      RETURNING id
    `;
    if (!rows[0]) throw new CloudinaryOperationError("Project not found.", 404);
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
