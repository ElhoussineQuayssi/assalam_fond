import crypto from "node:crypto";
import { getDatabase } from "@/lib/db";
import { getNeonAuth } from "@/lib/auth/server";

export const getAllAdmins = async () => {
  const sql = getDatabase();
  return sql`SELECT * FROM admins ORDER BY created_at DESC`;
};

export const createInvitation = async (invitationData) => {
  const {
    email = null,
    name = null,
    role = "admin",
    created_by,
  } = invitationData;
  if (!["admin", "super_admin"].includes(role)) {
    throw new Error("Invitation role must be admin or super_admin");
  }
  const token = crypto.randomBytes(32).toString("hex");
  const sql = getDatabase();
  const [invitation] = await sql`
    INSERT INTO invitations (token, email, name, role, created_by)
    VALUES (${token}, ${email}, ${name}, ${role}, ${created_by})
    RETURNING id, email, name, role, expires_at
  `;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return {
    ...invitation,
    token,
    invitationLink: `${siteUrl}/admin/signup?secret=${token}`,
  };
};

export const validateInvitation = async (token) => {
  const sql = getDatabase();
  const invitations = await sql`
    SELECT *
    FROM invitations
    WHERE token = ${token}
      AND used = false
      AND expires_at > now()
    LIMIT 1
  `;
  if (!invitations[0]) throw new Error("Invalid or expired invitation");
  return invitations[0];
};

export const createAdminFromInvitation = async (token, userData) => {
  const invitation = await validateInvitation(token);
  const email = String(userData.email || "")
    .trim()
    .toLowerCase();
  const password = userData.password;
  const name = String(userData.name || invitation.name || "").trim();
  if (!email || typeof password !== "string" || password.length < 8) {
    throw new Error(
      "A valid email and password of at least 8 characters are required",
    );
  }
  if (invitation.email && invitation.email.toLowerCase() !== email) {
    throw new Error(
      "This invitation is restricted to a different email address",
    );
  }
  if (!name) throw new Error("Name is required");

  const sql = getDatabase();
  const claimed = await sql`
    UPDATE invitations
    SET used = true
    WHERE id = ${invitation.id}
      AND used = false
      AND expires_at > now()
    RETURNING id
  `;
  if (!claimed[0]) throw new Error("Invalid or expired invitation");

  let user;
  try {
    const result = await getNeonAuth().signUp.email({ email, password, name });
    if (result.error) {
      throw new Error(result.error.message || "Neon Auth signup failed");
    }
    user = result.data.user;
  } catch (error) {
    await sql`UPDATE invitations SET used = false WHERE id = ${invitation.id}`;
    throw error;
  }

  try {
    const [admin] = await sql`
      INSERT INTO admins (id, name, email, role)
      VALUES (${user.id}, ${name}, ${email}, ${invitation.role})
      RETURNING *
    `;
    return admin;
  } catch (error) {
    throw new Error(
      `Neon Auth account was created, but the admin record could not be saved: ${error.message}`,
    );
  }
};

export const getAdminById = async (id) => {
  const sql = getDatabase();
  const admins = await sql`SELECT * FROM admins WHERE id = ${id} LIMIT 1`;
  if (!admins[0]) throw new Error("Admin not found");
  return admins[0];
};

export const updateAdmin = async (id, updateData) => {
  const fields = Object.entries(updateData).filter(([field]) =>
    ["name", "role"].includes(field),
  );
  if (
    fields.some(
      ([field, value]) =>
        field === "role" && !["admin", "super_admin"].includes(value),
    )
  ) {
    throw new Error("Admin role must be admin or super_admin");
  }
  if (fields.length === 0)
    throw new Error("No supported admin fields provided");

  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    parameters.push(value);
    return `"${field}" = $${parameters.length}`;
  });
  parameters.push(id);
  const sql = getDatabase();
  const admins = await sql.query(
    `UPDATE admins
     SET ${assignments.join(", ")}
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );
  if (!admins[0]) throw new Error("Admin not found");
  return admins[0];
};

export const deleteAdmin = async (id) => {
  const sql = getDatabase();
  const admins = await sql`DELETE FROM admins WHERE id = ${id} RETURNING id`;
  if (!admins[0]) throw new Error("Admin not found");
};
