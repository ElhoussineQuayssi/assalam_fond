import { createAuthClient } from "@neon/auth";
import { neon } from "@neondatabase/serverless";

const requiredVariables = [
  "DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "FIRST_SUPER_ADMIN_EMAIL",
  "FIRST_SUPER_ADMIN_NAME",
  "FIRST_SUPER_ADMIN_PASSWORD",
];
const missingVariables = requiredVariables.filter(
  (variable) => !process.env[variable],
);
if (missingVariables.length) {
  throw new Error(
    `Missing required environment variables: ${missingVariables.join(", ")}`,
  );
}

const sql = neon(process.env.DATABASE_URL);
const [existing] = await sql`
  SELECT count(*)::integer AS count
  FROM admins
  WHERE role = 'super_admin'
`;
if (existing.count > 0) {
  throw new Error("A super_admin already exists; refusing to create another.");
}

const email = process.env.FIRST_SUPER_ADMIN_EMAIL.trim().toLowerCase();
const name = process.env.FIRST_SUPER_ADMIN_NAME.trim();
const auth = createAuthClient(process.env.NEON_AUTH_BASE_URL);
const { data, error } = await auth.signUp.email({
  email,
  name,
  password: process.env.FIRST_SUPER_ADMIN_PASSWORD,
});
if (error) {
  throw new Error(`Neon Auth account creation failed: ${error.message}`);
}
if (!data?.user?.id) {
  throw new Error("Neon Auth did not return the new user ID.");
}

const admins = await sql`
  INSERT INTO admins (id, name, email, role)
  SELECT ${data.user.id}, ${name}, ${email}, 'super_admin'
  WHERE NOT EXISTS (
    SELECT 1 FROM admins WHERE role = 'super_admin'
  )
  RETURNING id, name, email, role
`;
if (!admins[0]) {
  throw new Error(
    "Another super_admin was created concurrently. The Neon Auth account exists but is not an admin.",
  );
}

console.log(`Created initial super_admin: ${admins[0].email}`);
