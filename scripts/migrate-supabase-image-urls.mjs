import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const MAPPING_PATH = fileURLToPath(
  new URL("../cloudinary_mapping.json", import.meta.url),
);
const PAGE_SIZE = 500;
const applyChanges = process.argv.includes("--apply");
const storageMarker = "/storage/v1/object/public/";
const mapping = JSON.parse(await readFile(MAPPING_PATH, "utf8"));

const verifiedAliases = {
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

const mappedPaths = new Map();
for (const entry of Object.values(mapping)) {
  const url = new URL(entry.old_url);
  const path = decodeURIComponent(url.pathname.split(storageMarker)[1] || "");
  if (path) mappedPaths.set(path, entry.new_url);
}
for (const [alias, key] of Object.entries(verifiedAliases)) {
  if (mapping[key]) mappedPaths.set(alias, mapping[key].new_url);
}

function mapUrl(value) {
  try {
    const url = new URL(value.replace(/^"|"$/g, "").trim());
    const markerIndex = url.pathname.indexOf(storageMarker);
    if (markerIndex === -1) return null;
    const path = decodeURIComponent(
      url.pathname.slice(markerIndex + storageMarker.length),
    );
    return mappedPaths.get(path) || null;
  } catch {
    return null;
  }
}

function replaceUrls(value) {
  if (typeof value === "string") {
    return value.replace(/https?:\/\/[^\s"'<>]+/g, (candidate) => {
      const trailing = candidate.match(/[),.;]+$/)?.[0] || "";
      const url = trailing ? candidate.slice(0, -trailing.length) : candidate;
      const mappedUrl = mapUrl(url);
      return mappedUrl ? `${mappedUrl}${trailing}` : candidate;
    });
  }
  if (Array.isArray(value)) return value.map(replaceUrls);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, replaceUrls(child)]),
    );
  }
  return value;
}

const databaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!databaseUrl || !serviceRoleKey) {
  throw new Error(
    "Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.",
  );
}

const supabase = createClient(databaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});
const targets = [
  { table: "projects", fields: ["image", "content", "excerpt"] },
  { table: "project_images", fields: ["image_url", "url"] },
  { table: "blog_posts", fields: ["image", "content", "excerpt"] },
  { table: "blogs_translation", fields: ["content", "excerpt"] },
  { table: "project_translations", fields: ["content", "excerpt"] },
];

let candidates = 0;
let updated = 0;

for (const { table, fields } of targets) {
  let offset = 0;
  let tableCandidates = 0;

  while (true) {
    const { data: rows, error } = await supabase
      .from(table)
      .select("*")
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`Failed to read ${table}: ${error.message}`);
    }

    for (const row of rows || []) {
      const changes = {};
      for (const field of fields) {
        if (row[field] === undefined || row[field] === null) continue;
        const replacement = replaceUrls(row[field]);
        if (JSON.stringify(replacement) !== JSON.stringify(row[field])) {
          changes[field] = replacement;
        }
      }

      if (Object.keys(changes).length === 0) continue;
      candidates++;
      tableCandidates++;
      const preview = Object.entries(changes)
        .map(([field, value]) => {
          const before = JSON.stringify(row[field]);
          const after = JSON.stringify(value);
          return `${field}: ${before.slice(0, 120)} -> ${after.slice(0, 120)}`;
        })
        .join("; ");
      console.log(
        `${applyChanges ? "UPDATE" : "DRY RUN"} ${table} id=${row.id}: ${preview}`,
      );

      if (applyChanges) {
        if (row.id === undefined || row.id === null) {
          throw new Error(`Cannot safely update ${table} row without an id.`);
        }
        const { error: updateError } = await supabase
          .from(table)
          .update(changes)
          .eq("id", row.id);
        if (updateError) {
          throw new Error(
            `Failed to update ${table} row ${row.id}: ${updateError.message}`,
          );
        }
        updated++;
      }
    }

    if (!rows || rows.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  console.log(`${table}: ${tableCandidates} matching row(s).`);
}

console.log(
  `${applyChanges ? `Updated ${updated}` : "Dry run; no rows changed"} of ${candidates} matching row(s).`,
);
