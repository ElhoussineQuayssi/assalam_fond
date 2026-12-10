import { getDatabase } from "@/lib/db";

export const getSettings = async (category = null) => {
  const sql = getDatabase();
  const categoryFilter = category ? sql`WHERE category = ${category}` : sql``;
  return sql`
    SELECT *
    FROM settings
    ${categoryFilter}
    ORDER BY category ASC, key ASC
  `;
};

export const getSetting = async (key) => {
  const sql = getDatabase();
  const settings = await sql`SELECT * FROM settings WHERE key = ${key} LIMIT 1`;
  if (!settings[0]) throw new Error(`Setting with key '${key}' not found`);
  return settings[0];
};

export const updateSetting = async (key, value, type = null) => {
  const sql = getDatabase();
  const settings = type
    ? await sql`
        UPDATE settings
        SET value = ${JSON.stringify(value)}::jsonb, type = ${type}
        WHERE key = ${key}
        RETURNING *
      `
    : await sql`
        UPDATE settings
        SET value = ${JSON.stringify(value)}::jsonb
        WHERE key = ${key}
        RETURNING *
      `;
  if (!settings[0]) throw new Error(`Setting with key '${key}' not found`);
  return settings[0];
};

export const updateSettings = async (settings) => {
  const results = [];
  for (const setting of settings) {
    try {
      results.push(
        await updateSetting(setting.key, setting.value, setting.type),
      );
    } catch (error) {
      throw new Error(
        `Failed to update setting '${setting.key}': ${error.message}`,
      );
    }
  }
  return results;
};

export const getSettingsGrouped = async () => {
  const settings = await getSettings();
  return settings.reduce((grouped, setting) => {
    const category = setting.category;
    if (!grouped[category]) grouped[category] = [];
    grouped[category].push(setting);
    return grouped;
  }, {});
};

export const getPublicSettings = async () => {
  const sql = getDatabase();
  return sql`
    SELECT key, value, type, category, description
    FROM settings
    WHERE is_public = true
    ORDER BY category ASC, key ASC
  `;
};
