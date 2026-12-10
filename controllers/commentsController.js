import { getDatabase } from "@/lib/db";

const normalizeComment = (comment) => ({
  ...comment,
  author_name: comment.name || "",
  author_email: comment.email || "",
});

export const getAllComments = async ({ publicOnly = false } = {}) => {
  const sql = getDatabase();
  const comments = publicOnly
    ? await sql`
        SELECT c.*
        FROM comments c
        JOIN blog_posts b ON b.id = c.post_id
        WHERE c.status = 'approved' AND b.status = 'published'
        ORDER BY c.created_at DESC
      `
    : await sql`SELECT * FROM comments ORDER BY created_at DESC`;
  return comments.map(normalizeComment);
};

export const createComment = async (commentData) => {
  const sql = getDatabase();
  const [comment] = await sql`
    INSERT INTO comments (post_id, parent_id, name, email, content, status)
    VALUES (
      ${commentData.post_id || commentData.blog_post_id || null},
      ${commentData.parent_id || null},
      ${commentData.name || commentData.author_name},
      ${commentData.email || commentData.author_email},
      ${commentData.content},
      'pending'
    )
    RETURNING *
  `;
  return normalizeComment(comment);
};

export const getCommentById = async (id) => {
  const sql = getDatabase();
  const comments = await sql`SELECT * FROM comments WHERE id = ${id} LIMIT 1`;
  if (!comments[0]) throw new Error("Comment not found");
  return normalizeComment(comments[0]);
};

export const updateComment = async (id, updateData) => {
  const payload = {
    ...updateData,
    ...(updateData.author_name !== undefined && {
      name: updateData.author_name,
    }),
    ...(updateData.author_email !== undefined && {
      email: updateData.author_email,
    }),
  };
  delete payload.author_name;
  delete payload.author_email;

  const allowedFields = new Set([
    "post_id",
    "parent_id",
    "name",
    "email",
    "content",
    "status",
  ]);
  const fields = Object.entries(payload).filter(([field]) =>
    allowedFields.has(field),
  );
  if (fields.length === 0) {
    throw new Error("No supported comment fields provided");
  }

  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    parameters.push(value);
    return `"${field}" = $${parameters.length}`;
  });
  parameters.push(id);
  const sql = getDatabase();
  const comments = await sql.query(
    `UPDATE comments
     SET ${assignments.join(", ")}
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );
  if (!comments[0]) throw new Error("Comment not found");
  return normalizeComment(comments[0]);
};

export const deleteComment = async (id) => {
  const sql = getDatabase();
  await sql`DELETE FROM comments WHERE id = ${id}`;
};
