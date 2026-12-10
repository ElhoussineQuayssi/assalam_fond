import { getAllBlogPosts } from "@/controllers/blogPostsController";
import { getAllProjects } from "@/controllers/projectsController";
import { getAllProjectImages } from "@/controllers/projectImagesController";
import { getSiteConfig } from "@/controllers/siteConfigController";
import { getAdminSession } from "@/lib/auth";

export async function getInitialAppData(locale = "") {
  const admin = await getAdminSession();
  const [blogData, projectData, siteConfig, allProjectImages] =
    await Promise.all([
      getAllBlogPosts({
        page: 1,
        limit: 100,
        locale,
        status: admin ? "all" : "published",
        publishedOnly: !admin,
        approvedCommentsOnly: !admin,
        sortBy: "published_at",
        sortOrder: "desc",
      }),
      getAllProjects({ locale, publishedOnly: !admin }),
      getSiteConfig(),
      getAllProjectImages({ publishedOnly: !admin }),
    ]);
  const projects = projectData.projects.map((project) => ({
    ...project,
    images: allProjectImages.filter((image) => image.project_id === project.id),
  }));
  return {
    blogs: blogData.blogs,
    projects,
    siteConfig,
    allProjectImages,
  };
}
