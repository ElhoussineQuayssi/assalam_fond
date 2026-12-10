import { getAuthHeaders } from "@/utils/api";

const CLIENT_IMAGE_LIMIT = 10 * 1024 * 1024;

async function getJsonOrThrow(response, fallbackMessage) {
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || fallbackMessage);
  }
  return result;
}

export async function uploadCloudinaryImage(file, { bucket, projectId } = {}) {
  if (file.size > CLIENT_IMAGE_LIMIT) {
    throw new Error("Image must be 10 MB or smaller.");
  }

  const headers = await getAuthHeaders();
  const signatureResponse = await fetch("/api/upload/project-image", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bucket,
      project_id: projectId,
      file_size: file.size,
      content_type: file.type,
    }),
  });
  const signature = await getJsonOrThrow(
    signatureResponse,
    "Could not authorize image upload.",
  );

  const uploadData = new FormData();
  uploadData.append("file", file);
  uploadData.append("api_key", signature.api_key);
  uploadData.append("asset_folder", signature.asset_folder);
  uploadData.append("overwrite", "false");
  uploadData.append("public_id", signature.public_id);
  uploadData.append("signature", signature.signature);
  uploadData.append("timestamp", String(signature.timestamp));
  uploadData.append("transformation", signature.transformation);
  uploadData.append("unique_filename", "false");

  const uploadResponse = await fetch(signature.upload_url, {
    method: "POST",
    body: uploadData,
  });
  const uploaded = await getJsonOrThrow(
    uploadResponse,
    "Cloudinary image upload failed.",
  );

  if (uploaded.public_id !== signature.public_id) {
    throw new Error("Cloudinary returned an unexpected public ID.");
  }

  return {
    public_id: uploaded.public_id,
    asset_folder: signature.asset_folder,
    secure_url: uploaded.secure_url,
  };
}

export async function verifyBlogCloudinaryImage(uploaded) {
  const headers = await getAuthHeaders();
  const response = await fetch("/api/upload/verify", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bucket: "blogs",
      public_id: uploaded.public_id,
      asset_folder: uploaded.asset_folder,
    }),
  });
  const result = await getJsonOrThrow(
    response,
    "Cloudinary image verification failed.",
  );
  return result.secure_url;
}
