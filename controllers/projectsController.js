import { getDatabase } from "@/lib/db";

// Validate content block structure
const validateContentBlock = (block) => {
  const validTypes = [
    "text",
    "services",
    "stats",
    "programme",
    "impact",
    "sponsorship",
    "timeline",
    "gallery",
    "list",
  ];
  if (!block || !block.type) {
    throw new Error("Content block must have a type");
  }

  if (!validTypes.includes(block.type)) {
    throw new Error(
      `Invalid content block type: ${block.type}. Valid types are: ${validTypes.join(", ")}`,
    );
  }

  switch (block.type) {
    case "text":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Text block requires heading content");
      }
      if (!block.content?.text || !block.content?.text.trim()) {
        throw new Error("Text block requires text content");
      }
      break;
    case "services":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Services block requires heading content");
      }
      if (
        !block.content?.categories ||
        !Array.isArray(block.content.categories)
      ) {
        throw new Error("Services block requires categories array");
      }
      if (block.content.categories.length === 0) {
        throw new Error("Services block requires at least one category");
      }
      break;
    case "stats":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Stats block requires heading content");
      }
      if (!block.content?.stats || !Array.isArray(block.content.stats)) {
        throw new Error("Stats block requires stats array");
      }
      if (block.content.stats.length === 0) {
        throw new Error("Stats block requires at least one stat");
      }
      break;
    case "programme":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Programme block requires heading content");
      }
      if (!block.content?.modules || !Array.isArray(block.content.modules)) {
        throw new Error("Programme block requires modules array");
      }
      if (block.content.modules.length === 0) {
        throw new Error("Programme block requires at least one module");
      }
      break;
    case "impact":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Impact block requires heading content");
      }
      if (!block.content?.impacts || !Array.isArray(block.content.impacts)) {
        throw new Error("Impact block requires impacts array");
      }
      if (block.content.impacts.length === 0) {
        throw new Error("Impact block requires at least one impact");
      }
      break;
    case "sponsorship":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Sponsorship block requires heading content");
      }
      if (!block.content?.formulas || !Array.isArray(block.content.formulas)) {
        throw new Error("Sponsorship block requires formulas array");
      }
      if (block.content.formulas.length === 0) {
        throw new Error("Sponsorship block requires at least one formula");
      }
      break;
    case "timeline":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Timeline block requires heading content");
      }
      if (!block.content?.events || !Array.isArray(block.content.events)) {
        throw new Error("Timeline block requires events array");
      }
      if (block.content.events.length === 0) {
        throw new Error("Timeline block requires at least one event");
      }
      break;
    case "gallery":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("Gallery block requires heading content");
      }
      break;
    case "list":
      if (!block.content?.heading || !block.content?.heading.trim()) {
        throw new Error("List block requires heading content");
      }
      if (!block.content?.items || !Array.isArray(block.content.items)) {
        throw new Error("List block requires items array");
      }
      if (block.content.items.length === 0) {
        throw new Error("List block requires at least one item");
      }
      break;
  }
};

// Comprehensive project data validation
export const validateProjectData = (data, options = {}) => {
  const errors = [];
  const { allowIncompleteContent = false } = options;

  if (!data) {
    errors.push("Project data is required");
    return errors;
  }

  // Required fields validation
  if (!data.title || data.title.trim().length === 0) {
    errors.push("Title is required");
  } else if (data.title.length > 200) {
    errors.push("Title must be 200 characters or less");
  }

  // Check for excerpt or description (description can be used as excerpt)
  const excerptText = data.excerpt || data.description;
  if (!excerptText || excerptText.trim().length === 0) {
    errors.push("Excerpt is required");
  } else if (excerptText.length > 500) {
    errors.push("Excerpt must be 500 characters or less");
  }

  if (!data.slug || data.slug.trim().length === 0) {
    errors.push("Slug is required");
  } else if (!/^[a-z0-9-]+$/.test(data.slug)) {
    errors.push(
      "Slug must contain only lowercase letters, numbers, and hyphens",
    );
  }

  // Array fields validation
  if (
    !data.categories ||
    !Array.isArray(data.categories) ||
    data.categories.length === 0
  ) {
    errors.push("At least one category is required");
  }

  if (!data.goals || !Array.isArray(data.goals) || data.goals.length === 0) {
    errors.push("At least one goal is required");
  }

  // Optional fields validation
  if (
    data.status &&
    !["draft", "published", "archived"].includes(data.status)
  ) {
    errors.push("Status must be one of: draft, published, archived");
  }

  // Content blocks validation - skip if allowIncompleteContent is true
  if (!allowIncompleteContent && data.content) {
    if (!Array.isArray(data.content)) {
      errors.push("Content must be an array");
    } else {
      data.content.forEach((block, index) => {
        try {
          validateContentBlock(block);
        } catch (error) {
          errors.push(`Content block ${index + 1}: ${error.message}`);
        }
      });
    }
  }

  return errors;
};

export const getAllProjects = async ({
  locale,
  publishedOnly = false,
} = {}) => {
  const sql = getDatabase();
  const statusFilter = publishedOnly
    ? sql`WHERE p.status = 'published'`
    : sql``;
  const translationJoin = locale
    ? sql`LEFT JOIN project_translations pt
          ON pt.project_id = p.id AND pt.lang = ${locale}`
    : sql``;
  const translationColumns = locale
    ? sql`pt.title AS translation_title,
          pt.excerpt AS translation_excerpt,
          pt.content AS translation_content`
    : sql`NULL::text AS translation_title,
          NULL::text AS translation_excerpt,
          NULL::jsonb AS translation_content`;

  const [countRow] = await sql`
    SELECT count(*)::integer AS count
    FROM projects p
    ${statusFilter}
  `;
  const rows = await sql`
    SELECT p.*, ${translationColumns}
    FROM projects p
    ${translationJoin}
    ${statusFilter}
    ORDER BY p.created_at DESC
  `;
  const projects = rows.map(
    ({
      translation_title,
      translation_excerpt,
      translation_content,
      ...project
    }) => ({
      ...project,
      title: translation_title || project.title,
      excerpt: translation_excerpt || project.excerpt,
      description: translation_excerpt || project.excerpt,
      content: translation_content || project.content,
    }),
  );

  return { projects, total: countRow.count };
};

export const createProject = async (projectData) => {
  // Validate required fields
  if (!projectData.title) {
    throw new Error("Title is required");
  }

  // Auto-generate slug if not provided
  if (!projectData.slug && projectData.title) {
    projectData.slug = projectData.title.toLowerCase().replace(/\s+/g, "-");
  }

  // Ensure arrays are properly formatted
  if (projectData.categories && typeof projectData.categories === "string") {
    projectData.categories = projectData.categories
      .split(",")
      .map((cat) => cat.trim())
      .filter((cat) => cat);
  }
  if (projectData.goals && typeof projectData.goals === "string") {
    projectData.goals = projectData.goals
      .split(",")
      .map((goal) => goal.trim())
      .filter((goal) => goal);
  }

  // Ensure content blocks are properly handled
  if (projectData.content) {
    // Validate content blocks structure
    if (Array.isArray(projectData.content)) {
      projectData.content = projectData.content.map((block) => ({
        id: block.id || Math.random().toString(36).substr(2, 9),
        type: block.type,
        content: block.content || {},
      }));
    }
  } else {
    projectData.content = [];
  }

  // Set default values
  projectData.status = projectData.status || "draft";

  const sql = getDatabase();
  const [project] = await sql`
    INSERT INTO projects (
      title, excerpt, people_helped, content, slug, status, start_date,
      location, categories, goals, image, created_at, updated_at
    )
    VALUES (
      ${projectData.title},
      ${projectData.excerpt || projectData.description},
      ${projectData.people_helped || null},
      ${JSON.stringify(projectData.content)}::jsonb,
      ${projectData.slug},
      ${projectData.status},
      ${projectData.start_date || null},
      ${projectData.location || null},
      ${projectData.categories || []},
      ${projectData.goals || []},
      ${projectData.image || ""},
      ${projectData.created_at || new Date().toISOString()},
      ${projectData.updated_at || new Date().toISOString()}
    )
    RETURNING *
  `;
  return project;
};

export const getProjectById = async (id, { publishedOnly = false } = {}) => {
  const sql = getDatabase();
  const rows = publishedOnly
    ? await sql`SELECT * FROM projects WHERE id = ${id} AND status = 'published' LIMIT 1`
    : await sql`SELECT * FROM projects WHERE id = ${id} LIMIT 1`;

  if (!rows[0]) throw new Error("Project not found");
  return { ...rows[0], description: rows[0].excerpt };
};

export const updateProject = async (id, updateData) => {
  // Validate required fields
  if (!updateData.title) {
    throw new Error("Title is required");
  }

  // Auto-generate slug if not provided and title is being updated
  if (!updateData.slug && updateData.title) {
    updateData.slug = updateData.title.toLowerCase().replace(/\s+/g, "-");
  }

  // Ensure arrays are properly formatted
  if (updateData.categories && typeof updateData.categories === "string") {
    updateData.categories = updateData.categories
      .split(",")
      .map((cat) => cat.trim())
      .filter((cat) => cat);
  }
  if (updateData.goals && typeof updateData.goals === "string") {
    updateData.goals = updateData.goals
      .split(",")
      .map((goal) => goal.trim())
      .filter((goal) => goal);
  }

  // Ensure content blocks are properly handled
  if (updateData.content) {
    // Validate content blocks structure
    if (Array.isArray(updateData.content)) {
      updateData.content = updateData.content.map((block) => ({
        id: block.id || Math.random().toString(36).substr(2, 9),
        type: block.type,
        content: block.content || {},
      }));
    }
  } else {
    updateData.content = [];
  }

  const allowedFields = new Set([
    "title",
    "excerpt",
    "people_helped",
    "content",
    "slug",
    "status",
    "start_date",
    "location",
    "categories",
    "goals",
    "image",
  ]);
  const fields = Object.entries(updateData).filter(([field]) =>
    allowedFields.has(field),
  );

  if (fields.length === 0)
    throw new Error("No supported project fields provided");

  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    const parameterValue =
      field === "content"
        ? JSON.stringify(value)
        : field === "start_date" && !value
          ? null
          : value;
    parameters.push(parameterValue);
    const cast = field === "content" ? "::jsonb" : "";
    return `"${field}" = $${parameters.length}${cast}`;
  });
  parameters.push(id);

  const sql = getDatabase();
  const rows = await sql.query(
    `UPDATE projects
     SET ${assignments.join(", ")}, updated_at = now()
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );

  if (!rows[0]) throw new Error("Project not found");
  return rows[0];
};

export const deleteProject = async (id) => {
  const sql = getDatabase();
  await sql`DELETE FROM projects WHERE id = ${id}`;
};
