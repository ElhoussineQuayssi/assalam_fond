import { getDatabase } from "@/lib/db";
import { deleteCloudinaryImageForUrl } from "@/utils/cloudinary/server";

export const getAllProjectImages = async (filters = {}) => {
  const sql = getDatabase();
  const projectFilter = filters.project_id
    ? sql`AND pi.project_id = ${filters.project_id}`
    : sql``;
  const statusFilter = filters.status
    ? sql`AND pi.status = ${filters.status}`
    : sql``;
  const visibilityJoin = filters.publishedOnly
    ? sql`JOIN projects p ON p.id = pi.project_id AND p.status = 'published'`
    : sql``;

  return sql`
    SELECT pi.*
    FROM project_images pi
    ${visibilityJoin}
    WHERE true ${projectFilter} ${statusFilter}
    ORDER BY pi.created_at DESC
  `;
};

export const createProjectImage = async (imageData) => {
  const sql = getDatabase();
  const [image] = await sql`
    INSERT INTO project_images (project_id, image_url, alt_text, status)
    VALUES (
      ${imageData.project_id},
      ${imageData.image_url},
      ${imageData.alt_text || null},
      ${imageData.status || null}
    )
    RETURNING *
  `;
  return image;
};

export const getProjectImageById = async (
  id,
  { publishedOnly = false } = {},
) => {
  const sql = getDatabase();
  const images = publishedOnly
    ? await sql`
        SELECT pi.*
        FROM project_images pi
        JOIN projects p ON p.id = pi.project_id AND p.status = 'published'
        WHERE pi.id = ${id}
        LIMIT 1
      `
    : await sql`SELECT * FROM project_images WHERE id = ${id} LIMIT 1`;
  if (!images[0]) throw new Error("Project image not found");
  return images[0];
};

export const updateProjectImage = async (id, updateData) => {
  const allowedFields = new Set(["image_url", "alt_text", "status"]);
  const fields = Object.entries(updateData).filter(([field]) =>
    allowedFields.has(field),
  );
  if (fields.length === 0) {
    throw new Error("No supported project image fields provided");
  }

  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    parameters.push(value);
    return `"${field}" = $${parameters.length}`;
  });
  parameters.push(id);
  const sql = getDatabase();
  const images = await sql.query(
    `UPDATE project_images
     SET ${assignments.join(", ")}
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );
  if (!images[0]) throw new Error("Project image not found");
  return images[0];
};

export const deleteProjectImage = async (id) => {
  const imageData = await getProjectImageById(id);

  if (!imageData) {
    throw new Error("Project image not found");
  }

  const imageUrl = imageData.image_url || imageData.url;
  if (imageUrl) {
    await deleteCloudinaryImageForUrl(imageUrl);
  }

  const sql = getDatabase();
  await sql`DELETE FROM project_images WHERE id = ${id}`;

  return { success: true, message: "Project image deleted successfully" };
};
