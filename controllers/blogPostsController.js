import { getDatabase } from "@/lib/db";

export const getAllBlogPosts = async (filters = {}) => {
  const {
    page = 1,
    limit = 10,
    search = "",
    status = "all",
    category = "all",
    sortBy = "updated_at",
    sortOrder = "desc",
    locale,
    publishedOnly = false,
    approvedCommentsOnly = false,
  } = filters;

  const sql = getDatabase();
  const searchPattern = `%${search}%`;
  const statusFilter =
    publishedOnly || status === "published"
      ? sql`AND b.status = 'published'`
      : status !== "all"
        ? sql`AND b.status = ${status}`
        : sql``;
  const categoryFilter =
    category !== "all" ? sql`AND b.category = ${category}` : sql``;
  const searchFilter = search
    ? locale
      ? sql`AND (
          b.title ILIKE ${searchPattern}
          OR b.content ILIKE ${searchPattern}
          OR b.excerpt ILIKE ${searchPattern}
          OR EXISTS (
            SELECT 1
            FROM blogs_translation search_translation
            WHERE search_translation.blog_id = b.id
              AND (
                search_translation.title ILIKE ${searchPattern}
                OR search_translation.content ILIKE ${searchPattern}
                OR search_translation.excerpt ILIKE ${searchPattern}
              )
          )
        )`
      : sql`AND (
          b.title ILIKE ${searchPattern}
          OR b.content ILIKE ${searchPattern}
          OR b.excerpt ILIKE ${searchPattern}
        )`
    : sql``;
  const translationJoin = locale
    ? sql`LEFT JOIN blogs_translation bt
          ON bt.blog_id = b.id AND bt.lang = ${locale}`
    : sql``;
  const commentFilter = approvedCommentsOnly
    ? sql`AND c.status = 'approved'`
    : sql``;
  const sortColumns = {
    created_at: "b.created_at",
    updated_at: "b.updated_at",
    published_at: "b.published_at",
    title: "b.title",
    category: "b.category",
    status: "b.status",
    views: "b.views",
  };
  const sortColumn = sortColumns[sortBy] || "b.updated_at";
  const sortDirection = sortOrder === "asc" ? "ASC" : "DESC";
  const sortExpression = sql.unsafe(`${sortColumn} ${sortDirection}`);
  const offset = (page - 1) * limit;

  const filterSql = sql`${statusFilter} ${categoryFilter} ${searchFilter}`;
  const [countRow] = await sql`
    SELECT count(*)::integer AS count
    FROM blog_posts b
    WHERE true ${filterSql}
  `;
  const blogs = await sql`
    SELECT
      b.*,
      COALESCE(
        (
          SELECT json_agg(c ORDER BY c.created_at ASC)
          FROM comments c
          WHERE c.post_id = b.id ${commentFilter}
        ),
        '[]'::json
      ) AS comments,
      bt.title AS translation_title,
      bt.excerpt AS translation_excerpt,
      bt.content AS translation_content
    FROM blog_posts b
    ${translationJoin}
    WHERE true ${filterSql}
    ORDER BY ${sortExpression}
    LIMIT ${limit} OFFSET ${offset}
  `;
  const normalizedBlogs = blogs.map(
    ({
      translation_title,
      translation_excerpt,
      translation_content,
      ...blog
    }) => ({
      ...blog,
      title: translation_title || blog.title,
      excerpt: translation_excerpt || blog.excerpt,
      content: translation_content || blog.content,
    }),
  );

  return {
    blogs: normalizedBlogs,
    total: countRow.count,
    page,
    limit,
  };
};

export const createBlogPost = async (blogPostData) => {
  const processedData = { ...blogPostData };

  // Extract translation data if present
  const translations = [];
  if (
    processedData.title_en ||
    processedData.excerpt_en ||
    processedData.content_en
  ) {
    translations.push({
      lang: "en",
      title: processedData.title_en,
      excerpt: processedData.excerpt_en,
      content: processedData.content_en,
    });
  }
  if (
    processedData.title_ar ||
    processedData.excerpt_ar ||
    processedData.content_ar
  ) {
    translations.push({
      lang: "ar",
      title: processedData.title_ar,
      excerpt: processedData.excerpt_ar,
      content: processedData.content_ar,
    });
  }

  // Remove translation fields from main data
  delete processedData.title_en;
  delete processedData.excerpt_en;
  delete processedData.content_en;
  delete processedData.title_ar;
  delete processedData.excerpt_ar;
  delete processedData.content_ar;

  // Auto-generate slug from title if not provided
  if (!processedData.slug && processedData.title) {
    processedData.slug = processedData.title.toLowerCase().replace(/\s+/g, "-");
  }

  // Initialize views to 0 if not provided
  processedData.views = processedData.views || 0;

  const sql = getDatabase();
  const [blogPost] = await sql`
    INSERT INTO blog_posts (
      title, excerpt, content, slug, category, status, published_at,
      tags, image, views
    )
    VALUES (
      ${processedData.title || ""},
      ${processedData.excerpt || ""},
      ${processedData.content || ""},
      ${processedData.slug},
      ${processedData.category},
      ${processedData.status || "draft"},
      ${processedData.published_at || null},
      ${processedData.tags || ""},
      ${processedData.image || ""},
      ${processedData.views}
    )
    RETURNING *
  `;

  // Save translations
  if (translations.length > 0) {
    const translationData = translations.map((translation) => ({
      ...translation,
      blog_id: blogPost.id,
    }));

    await sql`
      INSERT INTO blogs_translation (blog_id, lang, title, excerpt, content)
      SELECT blog_id, lang, title, excerpt, content
      FROM jsonb_to_recordset(${JSON.stringify(translationData)}::jsonb)
        AS item(blog_id uuid, lang varchar(2), title text, excerpt text, content text)
    `;
  }

  return blogPost;
};

export const getBlogPostById = async (id, { publishedOnly = false } = {}) => {
  const sql = getDatabase();
  const posts = publishedOnly
    ? await sql`
        SELECT b.*,
          COALESCE(
            (SELECT json_agg(c ORDER BY c.created_at ASC)
             FROM comments c
             WHERE c.post_id = b.id AND c.status = 'approved'),
            '[]'::json
          ) AS comments
        FROM blog_posts b
        WHERE b.id = ${id} AND b.status = 'published'
        LIMIT 1
      `
    : await sql`
        SELECT b.*,
          COALESCE(
            (SELECT json_agg(c ORDER BY c.created_at ASC)
             FROM comments c
             WHERE c.post_id = b.id),
            '[]'::json
          ) AS comments
        FROM blog_posts b
        WHERE b.id = ${id}
        LIMIT 1
      `;
  if (!posts[0]) throw new Error("Blog post not found");
  return posts[0];
};

export const getBlogPostWithTranslations = async (id) => {
  // Get main blog
  const sql = getDatabase();
  const mainBlogs =
    await sql`SELECT * FROM blog_posts WHERE id = ${id} LIMIT 1`;
  const mainBlog = mainBlogs[0];
  if (!mainBlog) throw new Error("Blog post not found");

  // Get translations
  const translations =
    await sql`SELECT * FROM blogs_translation WHERE blog_id = ${id}`;

  // Transform to multilingual structure
  const multilingualData = {
    // Shared fields
    slug: mainBlog.slug,
    category: mainBlog.category,
    status: mainBlog.status,
    published_at: mainBlog.published_at,
    tags: mainBlog.tags || "",
    image: mainBlog.image,

    // Multilingual fields
    title: {
      fr: mainBlog.title || "",
      en: "",
      ar: "",
    },
    excerpt: {
      fr: mainBlog.excerpt || "",
      en: "",
      ar: "",
    },
    content: {
      fr: mainBlog.content || "",
      en: "",
      ar: "",
    },
  };

  // Fill in translation data
  translations.forEach((translation) => {
    if (translation.lang === "en") {
      multilingualData.title.en = translation.title || "";
      multilingualData.excerpt.en = translation.excerpt || "";
      multilingualData.content.en = translation.content || "";
    } else if (translation.lang === "ar") {
      multilingualData.title.ar = translation.title || "";
      multilingualData.excerpt.ar = translation.excerpt || "";
      multilingualData.content.ar = translation.content || "";
    }
  });

  return multilingualData;
};

export const updateBlogPost = async (id, updateData) => {
  const processedData = { ...updateData };

  // Extract translation data if present
  const translations = [];
  if (
    processedData.title_en !== undefined ||
    processedData.excerpt_en !== undefined ||
    processedData.content_en !== undefined
  ) {
    translations.push({
      lang: "en",
      title: processedData.title_en,
      excerpt: processedData.excerpt_en,
      content: processedData.content_en,
    });
  }
  if (
    processedData.title_ar !== undefined ||
    processedData.excerpt_ar !== undefined ||
    processedData.content_ar !== undefined
  ) {
    translations.push({
      lang: "ar",
      title: processedData.title_ar,
      excerpt: processedData.excerpt_ar,
      content: processedData.content_ar,
    });
  }

  // Remove translation fields from main data
  delete processedData.title_en;
  delete processedData.excerpt_en;
  delete processedData.content_en;
  delete processedData.title_ar;
  delete processedData.excerpt_ar;
  delete processedData.content_ar;

  const allowedFields = new Set([
    "title",
    "excerpt",
    "content",
    "slug",
    "category",
    "status",
    "published_at",
    "tags",
    "image",
    "views",
  ]);
  const fields = Object.entries(processedData).filter(([field]) =>
    allowedFields.has(field),
  );
  const parameters = [];
  const assignments = fields.map(([field, value]) => {
    parameters.push(field === "published_at" && !value ? null : value);
    return `"${field}" = $${parameters.length}`;
  });
  if (assignments.length === 0)
    throw new Error("No supported blog post fields provided");
  parameters.push(id);

  const sql = getDatabase();
  const updatedBlogs = await sql.query(
    `UPDATE blog_posts
     SET ${assignments.join(", ")}, updated_at = now()
     WHERE id = $${parameters.length}
     RETURNING *`,
    parameters,
  );
  if (!updatedBlogs[0]) throw new Error("Blog post not found");

  const blogPost = updatedBlogs[0];

  // Save/update translations
  if (translations.length > 0) {
    for (const translation of translations) {
      await sql`
        INSERT INTO blogs_translation (blog_id, lang, title, excerpt, content)
        VALUES (
          ${id},
          ${translation.lang},
          ${translation.title || null},
          ${translation.excerpt || null},
          ${translation.content || null}
        )
        ON CONFLICT (blog_id, lang)
        DO UPDATE SET
          title = EXCLUDED.title,
          excerpt = EXCLUDED.excerpt,
          content = EXCLUDED.content,
          updated_at = now()
      `;
    }
  }

  return blogPost;
};

export const deleteBlogPost = async (id) => {
  const sql = getDatabase();
  await sql`DELETE FROM blog_posts WHERE id = ${id}`;
};

export const saveBlogTranslations = async (blogId, translationData) => {
  // Extract translation data from multilingual structure
  const translations = [];

  // English translation
  if (translationData.title?.en) {
    translations.push({
      lang: "en",
      title: translationData.title.en,
      excerpt: translationData.excerpt.en || "",
      content: translationData.content.en || "",
      blog_id: blogId,
    });
  }

  // Arabic translation
  if (translationData.title?.ar) {
    translations.push({
      lang: "ar",
      title: translationData.title.ar,
      excerpt: translationData.excerpt.ar || "",
      content: translationData.content.ar || "",
      blog_id: blogId,
    });
  }

  // Save translations to database
  if (translations.length > 0) {
    const sql = getDatabase();
    for (const translation of translations) {
      await sql`
        INSERT INTO blogs_translation (blog_id, lang, title, excerpt, content)
        VALUES (
          ${translation.blog_id},
          ${translation.lang},
          ${translation.title},
          ${translation.excerpt},
          ${translation.content}
        )
        ON CONFLICT (blog_id, lang)
        DO UPDATE SET
          title = EXCLUDED.title,
          excerpt = EXCLUDED.excerpt,
          content = EXCLUDED.content,
          updated_at = now()
      `;
    }
  }

  return { message: "Translations saved successfully" };
};
