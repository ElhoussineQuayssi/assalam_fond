import { NextResponse } from "next/server";
import {
  deleteProjectImage,
  getProjectImageById,
  updateProjectImage,
} from "@/controllers/projectImagesController";
import {
  CloudinaryOperationError,
  getProjectAssetFolder,
  getProjectRecord,
  verifyUploadedAsset,
} from "@/utils/cloudinary/server";
import { getAdminSession, requireAdminAuth } from "@/lib/auth";

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const data = await getProjectImageById(id, {
      publishedOnly: !(await getAdminSession()),
    });
    return NextResponse.json(data);
  } catch (error) {
    const status = error.message === "Project image not found" ? 404 : 500;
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
    const currentImage = await getProjectImageById(id);
    const updateData = {};

    if (Object.hasOwn(body, "alt_text")) {
      updateData.alt_text = body.alt_text || null;
    }

    if (body.public_id) {
      const project = await getProjectRecord(currentImage.project_id);
      const assetFolder = await getProjectAssetFolder(project);
      const asset = await verifyUploadedAsset(body.public_id, assetFolder);
      updateData.image_url = asset.secure_url;
    } else if (body.image_url) {
      return NextResponse.json(
        { error: "A verified Cloudinary public_id is required." },
        { status: 400 },
      );
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No supported project image changes were provided." },
        { status: 400 },
      );
    }

    const data = await updateProjectImage(id, updateData);
    return NextResponse.json(data);
  } catch (error) {
    const status = error.message === "Project image not found" ? 404 : 500;
    if (error instanceof CloudinaryOperationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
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
    const result = await deleteProjectImage(id);
    return NextResponse.json({
      success: true,
      message: result.message || "Project image deleted successfully",
      data: result,
    });
  } catch (error) {
    console.error("Delete project image error:", error);
    const status = error.message === "Project image not found" ? 404 : 500;
    return NextResponse.json(
      {
        success: false,
        error: error.message,
      },
      { status },
    );
  }
}
