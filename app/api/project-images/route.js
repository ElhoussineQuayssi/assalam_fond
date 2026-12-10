import { NextResponse } from "next/server";
import {
  createProjectImage,
  getAllProjectImages,
} from "@/controllers/projectImagesController";
import { getAdminSession, requireAdminAuth } from "@/lib/auth";
import {
  CloudinaryOperationError,
  deleteCloudinaryAsset,
  getProjectAssetFolder,
  getProjectRecord,
  verifyUploadedAsset,
} from "@/utils/cloudinary/server";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const project_id = searchParams.get("project_id");
    const status = searchParams.get("status");

    const filters = {};
    if (project_id) filters.project_id = project_id;
    if (status) filters.status = status;
    filters.publishedOnly = !(await getAdminSession());

    const data = await getAllProjectImages(filters);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let uploadedPublicId;
  try {
    const body = await request.json();
    const project = await getProjectRecord(body.project_id);
    const assetFolder = await getProjectAssetFolder(project);
    const asset = await verifyUploadedAsset(body.public_id, assetFolder);
    uploadedPublicId = asset.public_id;
    const data = await createProjectImage({
      project_id: project.id,
      image_url: asset.secure_url,
      alt_text: body.alt_text || null,
    });
    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    console.error("Create project image error:", error);
    if (uploadedPublicId) {
      try {
        await deleteCloudinaryAsset(uploadedPublicId);
      } catch (cleanupError) {
        console.error(
          "Failed to clean up unrecorded Cloudinary image:",
          cleanupError,
        );
      }
    }
    const status =
      error instanceof CloudinaryOperationError ? error.status : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}
