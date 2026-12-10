import { getTranslations } from "next-intl/server";
import { getProjectById } from "@/controllers/projectsController";
import ProjectDetailPage from "./ProjectDetailPage";

export async function generateMetadata({ params }) {
  const { locale, id } = await params;
  try {
    const project = await getProjectById(id, { publishedOnly: true });
    if (!project) {
      return {
        title: "Project Not Found",
        description: "The requested project could not be found.",
      };
    }

    const t = await getTranslations({ locale, namespace: "Projects" });

    return {
      title: `${project.title} - ${t("hero.title")}`,
      description: project.description,
    };
  } catch (error) {
    console.error("Error fetching project for metadata:", error);
    return {
      title: "Project",
      description: "Learn about our projects.",
    };
  }
}

export default function Page({ params }) {
  return <ProjectDetailPage params={params} />;
}
