import { getDatabase } from "@/lib/db";

export const getSiteConfig = async () => {
  const sql = getDatabase();
  const configs = await sql`SELECT * FROM site_config ORDER BY id LIMIT 1`;
  if (!configs[0]) throw new Error("Site config not found");
  return configs[0];
};

export const updateSiteConfig = async (updateData) => {
  const allowedFields = new Set(["arabe_logo", "english_logo", "french_logo"]);
  const fields = Object.entries(updateData).filter(([field]) =>
    allowedFields.has(field),
  );
  if (fields.length === 0) {
    throw new Error("No supported site config fields provided");
  }

  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    parameters.push(value);
    return `"${field}" = $${parameters.length}`;
  });
  parameters.push(updateData.id);
  const sql = getDatabase();
  const configs = await sql.query(
    `UPDATE site_config
     SET ${assignments.join(", ")}
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );
  if (!configs[0]) throw new Error("Site config not found");
  return configs[0];
};
