import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import {
  CloudinaryOperationError,
  verifyUploadedAsset,
} from "@/utils/cloudinary/server";

export async function POST(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const {
      bucket,
      public_id: publicId,
      asset_folder: assetFolder,
    } = await request.json();

    if (bucket !== "blogs" || assetFolder !== "blogs") {
      return NextResponse.json(
        { error: "Unsupported upload destination." },
        { status: 400 },
      );
    }

    const asset = await verifyUploadedAsset(publicId, "blogs");
    return NextResponse.json({
      public_id: asset.public_id,
      secure_url: asset.secure_url,
    });
  } catch (error) {
    console.error("Cloudinary upload verification error:", error);
    const status =
      error instanceof CloudinaryOperationError ? error.status : 500;
    return NextResponse.json(
      { error: error.message || "Failed to verify Cloudinary upload" },
      { status },
    );
  }
}
