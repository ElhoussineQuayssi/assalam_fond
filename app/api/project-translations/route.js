import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { getAdminSession, requireAdminAuth } from "@/lib/auth";

const errorResponse = (message, status = 400, details = null) =>
  NextResponse.json(
    {
      success: false,
      error: message,
      ...(details && { details }),
      timestamp: new Date().toISOString(),
    },
    { status },
  );

const successResponse = (data) =>
  NextResponse.json({
    success: true,
    data,
    timestamp: new Date().toISOString(),
  });

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("project_id");
    const lang = searchParams.get("lang");
    if (!projectId) return errorResponse("project_id query param is required");

    const admin = await getAdminSession();
    const sql = getDatabase();
    const translations = admin
      ? await sql`
          SELECT pt.*
          FROM project_translations pt
          WHERE pt.project_id = ${projectId}
            ${lang ? sql`AND pt.lang = ${lang}` : sql``}
        `
      : await sql`
          SELECT pt.*
          FROM project_translations pt
          JOIN projects p ON p.id = pt.project_id
          WHERE pt.project_id = ${projectId}
            AND p.status = 'published'
            ${lang ? sql`AND pt.lang = ${lang}` : sql``}
        `;

    return successResponse(lang ? translations[0] || null : translations);
  } catch (error) {
    console.error("Project translations query failed:", error);
    return errorResponse("Failed to fetch translation", 500, error.message);
  }
}

export async function POST(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const {
      project_id,
      lang,
      title,
      excerpt,
      people_helped,
      content,
      slug,
      metadata,
    } = await request.json();
    if (!project_id || !lang) {
      return errorResponse("project_id and lang are required in body");
    }

    const sql = getDatabase();
    const rows = await sql`
      INSERT INTO project_translations (
        project_id, lang, title, excerpt, people_helped, content, slug, metadata
      )
      VALUES (
        ${project_id},
        ${lang},
        ${title || null},
        ${excerpt || null},
        ${people_helped || null},
        ${content == null ? null : JSON.stringify(content)}::jsonb,
        ${slug || null},
        ${JSON.stringify(metadata || {})}::jsonb
      )
      ON CONFLICT (project_id, lang)
      DO UPDATE SET
        title = EXCLUDED.title,
        excerpt = EXCLUDED.excerpt,
        people_helped = EXCLUDED.people_helped,
        content = EXCLUDED.content,
        slug = EXCLUDED.slug,
        metadata = EXCLUDED.metadata,
        updated_at = now()
      RETURNING *
    `;
    return successResponse(rows[0]);
  } catch (error) {
    console.error("Project translation upsert failed:", error);
    if (error.code === "23505" || error.message?.includes("duplicate key")) {
      return errorResponse("Slug already in use", 409, error.message);
    }
    return errorResponse("Failed to upsert translation", 500, error.message);
  }
}
