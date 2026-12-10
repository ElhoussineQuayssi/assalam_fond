import "server-only";
import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { createClient } from "@/utils/supabase/client";
import { getCloudinaryPublicId, getMappedPublicId } from "./mapping";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const UPLOAD_TRANSFORMATION = "f_webp,q_80";

const PROJECTS_ASSET_FOLDER = "projets";
const FOLDER_CACHE_TTL_MS = 60 * 1000;
let projectFoldersCache;
let projectFoldersCacheExpiresAt = 0;

export class CloudinaryOperationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "CloudinaryOperationError";
    this.status = status;
  }
}

export function getCloudinaryConfig() {
  const config = cloudinary.config();
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error("Cloudinary server configuration is missing.");
  }
  return config;
}

function safeSegment(value, label) {
  const segment = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!segment || segment.length > 100) {
    throw new CloudinaryOperationError(`Invalid ${label}.`);
  }

  return segment;
}

async function listProjectFolders() {
  getCloudinaryConfig();
  if (projectFoldersCache && Date.now() < projectFoldersCacheExpiresAt) {
    return projectFoldersCache;
  }

  const folders = [];
  let nextCursor;
  do {
    const response = await cloudinary.api.sub_folders(PROJECTS_ASSET_FOLDER, {
      max_results: 500,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    });
    folders.push(...(response.folders || []));
    nextCursor = response.next_cursor;
  } while (nextCursor);

  projectFoldersCache = folders;
  projectFoldersCacheExpiresAt = Date.now() + FOLDER_CACHE_TTL_MS;
  return folders;
}

export function clearProjectFolderCache() {
  projectFoldersCache = undefined;
  projectFoldersCacheExpiresAt = 0;
}

export async function getProjectRecord(projectId) {
  if (typeof projectId !== "string" && typeof projectId !== "number") {
    throw new CloudinaryOperationError("Project ID is required.");
  }

  const { data, error } = await createClient()
    .from("projects")
    .select("id, slug, image")
    .eq("id", projectId)
    .single();

  if (error || !data) {
    throw new CloudinaryOperationError("Project not found.", 404);
  }

  return data;
}

export async function getProjectAssetFolder(project) {
  getCloudinaryConfig();
  if (!project?.id || !project?.slug) {
    throw new CloudinaryOperationError(
      "Project must have an ID and slug before uploading images.",
    );
  }

  const projectId = safeSegment(project.id, "project ID");
  const currentSlug = safeSegment(project.slug, "project slug");
  const existingFolders = (await listProjectFolders()).filter((folder) =>
    folder.name?.startsWith(`${projectId}-`),
  );

  if (existingFolders.length > 1) {
    throw new CloudinaryOperationError(
      "Multiple Cloudinary folders match this project ID; refusing to guess.",
      409,
    );
  }

  if (existingFolders.length === 1) {
    return (
      existingFolders[0].path ||
      `${PROJECTS_ASSET_FOLDER}/${existingFolders[0].name}`
    );
  }

  return `${PROJECTS_ASSET_FOLDER}/${projectId}-${currentSlug}`;
}

export async function createUploadSignature({
  bucket,
  projectId,
  fileSize,
  contentType,
}) {
  getCloudinaryConfig();

  if (typeof contentType !== "string" || !contentType.startsWith("image/")) {
    throw new CloudinaryOperationError("Unsupported image format.", 415);
  }
  if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
    throw new CloudinaryOperationError("A valid image size is required.");
  }
  if (fileSize > MAX_IMAGE_BYTES) {
    throw new CloudinaryOperationError("Image must be 10 MB or smaller.", 413);
  }

  let assetFolder;
  if (bucket === "blogs") {
    assetFolder = "blogs";
  } else if (bucket === "projects") {
    const project = await getProjectRecord(projectId);
    assetFolder = await getProjectAssetFolder(project);
  } else {
    throw new CloudinaryOperationError("Unsupported upload destination.");
  }

  const publicId = `${assetFolder}/${randomUUID()}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    asset_folder: assetFolder,
    overwrite: false,
    public_id: publicId,
    timestamp,
    transformation: UPLOAD_TRANSFORMATION,
    unique_filename: false,
  };
  const { api_key, api_secret, cloud_name } = cloudinary.config();

  return {
    api_key,
    asset_folder: assetFolder,
    cloud_name,
    public_id: publicId,
    signature: cloudinary.utils.api_sign_request(params, api_secret),
    timestamp,
    transformation: UPLOAD_TRANSFORMATION,
    upload_url: `https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`,
  };
}

export async function verifyUploadedAsset(publicId, expectedFolder) {
  getCloudinaryConfig();
  if (
    typeof publicId !== "string" ||
    !publicId.startsWith(`${expectedFolder}/`)
  ) {
    throw new CloudinaryOperationError(
      "Uploaded image does not belong to the requested folder.",
      403,
    );
  }

  const asset = await cloudinary.api.resource(publicId, {
    resource_type: "image",
  });
  if (
    asset.public_id !== publicId ||
    asset.asset_folder !== expectedFolder ||
    !asset.secure_url
  ) {
    throw new CloudinaryOperationError(
      "Cloudinary image ownership could not be verified.",
      403,
    );
  }

  return asset;
}

export async function deleteCloudinaryAsset(publicId) {
  getCloudinaryConfig();
  const result = await cloudinary.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: "image",
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(
      `Cloudinary deletion failed: ${result.result || "unknown error"}`,
    );
  }
  return result;
}

export async function deleteCloudinaryImageForUrl(imageUrl) {
  const publicId =
    getMappedPublicId(imageUrl) || getCloudinaryPublicId(imageUrl);
  if (!publicId) {
    if (typeof imageUrl === "string" && imageUrl.includes(".supabase.co/")) {
      console.warn("No Cloudinary mapping found for legacy image URL.");
      return { deleted: false, reason: "mapping_missing" };
    }
    return { deleted: false, reason: "public_id_unavailable" };
  }

  await deleteCloudinaryAsset(publicId);
  return { deleted: true, public_id: publicId };
}
