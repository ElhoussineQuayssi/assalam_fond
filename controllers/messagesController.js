import { getDatabase } from "@/lib/db";

export const getAllMessages = async () => {
  const sql = getDatabase();
  return sql`SELECT * FROM messages ORDER BY created_at DESC`;
};

export const createMessage = async (messageData) => {
  const sql = getDatabase();
  await sql`
    INSERT INTO messages (
      name, first_name, last_name, email, phone, subject, message, type, status
    )
    VALUES (
      ${messageData.name || null},
      ${messageData.first_name || null},
      ${messageData.last_name || null},
      ${messageData.email},
      ${messageData.phone || null},
      ${messageData.subject || null},
      ${messageData.message},
      ${messageData.type || null},
      'unread'
    )
  `;
  return { message: "Message sent successfully" };
};

export const updateMessage = async (id, updateData) => {
  const allowedFields = new Set([
    "name",
    "first_name",
    "last_name",
    "email",
    "phone",
    "subject",
    "message",
    "type",
    "status",
  ]);
  const fields = Object.entries(updateData).filter(([field]) =>
    allowedFields.has(field),
  );
  if (fields.length === 0) {
    throw new Error("No supported message fields provided");
  }

  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    parameters.push(value);
    return `"${field}" = $${parameters.length}`;
  });
  parameters.push(id);
  const sql = getDatabase();
  const messages = await sql.query(
    `UPDATE messages
     SET ${assignments.join(", ")}, updated_at = now()
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );
  if (!messages[0]) throw new Error("Message not found");
  return messages[0];
};

export const deleteMessage = async (id) => {
  const sql = getDatabase();
  await sql`DELETE FROM messages WHERE id = ${id}`;
};
