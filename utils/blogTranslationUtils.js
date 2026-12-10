async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Blog request failed");
  }
  return data;
}

export const saveBlogWithTranslations = async (formData, blogId = null) => {
  const mainBlog = {
    title: formData.title.fr,
    excerpt: formData.excerpt.fr,
    content: formData.content.fr,
    slug: formData.slug,
    category: formData.category,
    status: formData.status,
    published_at: formData.published_at || null,
    tags: formData.tags,
    image: formData.image,
  };
  const blog = await requestJson(
    blogId ? `/api/blog-posts/${blogId}` : "/api/blog-posts",
    {
      method: blogId ? "PUT" : "POST",
      body: JSON.stringify(mainBlog),
    },
  );
  const result = await requestJson(`/api/blog-posts/${blog.id}/translations`, {
    method: "PUT",
    body: JSON.stringify({
      title: { en: formData.title.en, ar: formData.title.ar },
      excerpt: { en: formData.excerpt.en, ar: formData.excerpt.ar },
      content: { en: formData.content.en, ar: formData.content.ar },
    }),
  });
  if (!result) throw new Error("Unable to save blog translations");
  return blog;
};

export const loadBlogWithTranslations = async (blogId) =>
  requestJson(`/api/blog-posts/${blogId}/translations`);
