import mapping from "@/cloudinary_mapping.json";

const verifiedPathAliases = {
  "Assalam/fondation francais.png": "assalam/logo_fr.png",
  "Assalam/fondation arabe.png": "assalam/logo_ar.png",
  "Assalam/fondation anglais.png": "assalam/logo_an.png",
  "Assalam/markaz_himaya.png": "assalam/partners/markaz_himaya.png",
  "Assalam/mobadara.jpeg": "assalam/partners/mobadara.jpeg",
  "Assalam/niyabat_anfa.jpg": "assalam/partners/niyabat_anfa.jpg",
  "Assalam/ta3awon_lwatani.png": "assalam/partners/ta3awon_lwatani.png",
  "projects/Centre/IDC08872.JPG":
    "projets/1700000000000-centre-himaya/IDC08872.JPG",
};

const decodePath = (path) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

const getStoragePath = (value) => {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value.replace(/^"|"$/g, "").trim());
    const marker = "/storage/v1/object/public/";
    const markerIndex = url.pathname.indexOf(marker);
    if (markerIndex === -1) return null;
    return decodePath(url.pathname.slice(markerIndex + marker.length));
  } catch {
    return null;
  }
};

const entriesByStoragePath = new Map();
for (const [key, entry] of Object.entries(mapping)) {
  const path = getStoragePath(entry.old_url);
  if (path) entriesByStoragePath.set(path, { ...entry, key });
}

for (const [alias, key] of Object.entries(verifiedPathAliases)) {
  const entry = mapping[key];
  if (entry) entriesByStoragePath.set(alias, { ...entry, key });
}

const entriesByPublicId = new Map(
  Object.entries(mapping).map(([key, entry]) => [
    entry.public_id,
    { ...entry, key },
  ]),
);

export function getMappedImage(value) {
  const storagePath = getStoragePath(value);
  if (!storagePath) return null;
  return entriesByStoragePath.get(storagePath) || null;
}

export function resolveCloudinaryUrl(value) {
  return getMappedImage(value)?.new_url || value;
}

export function resolveImageUrls(value) {
  if (typeof value === "string") return resolveCloudinaryUrl(value);
  if (Array.isArray(value)) return value.map(resolveImageUrls);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        resolveImageUrls(nestedValue),
      ]),
    );
  }
  return value;
}

export function getMappedPublicId(value) {
  return getMappedImage(value)?.public_id || null;
}

export function getMappedImageByPublicId(publicId) {
  return entriesByPublicId.get(publicId) || null;
}

export function getCloudinaryPublicId(value) {
  const mappedPublicId = getMappedPublicId(value);
  if (mappedPublicId) return mappedPublicId;

  if (typeof value !== "string") return null;

  try {
    const url = new URL(value.replace(/^"|"$/g, "").trim());
    if (url.hostname !== "res.cloudinary.com") return null;

    const uploadMarker = "/image/upload/";
    const uploadIndex = url.pathname.indexOf(uploadMarker);
    if (uploadIndex === -1) return null;

    const pathParts = url.pathname
      .slice(uploadIndex + uploadMarker.length)
      .split("/");
    const versionIndex = pathParts.findIndex((part) => /^v\d+$/.test(part));
    if (versionIndex !== -1) pathParts.splice(0, versionIndex + 1);
    const publicId = decodePath(pathParts.join("/")).replace(/\.[^/.]+$/, "");
    return publicId || null;
  } catch {
    return null;
  }
}
