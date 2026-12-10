"use client";
import { useParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { resolveImageUrls } from "@/utils/cloudinary/mapping";

const AppDataContext = createContext();

/**
 * @typedef {Object} AppDataContextType
 * @property {Array} blogs - Blog posts data
 * @property {Array} projects - Projects data
 * @property {Object|null} siteConfig - Site configuration
 * @property {Array} allProjectImages - All project images
 * @property {boolean} loading - Loading state
 * @property {string} selectedLanguage - Selected language
 * @property {Function} setSelectedLanguage - Function to set selected language
 * @property {Function} addComment - Function to add a comment
 * @property {Function} sendMessage - Function to send a message
 * @property {Function} refreshData - Function to refresh data
 */

export const AppDataProvider = ({ children, initialData = {} }) => {
  const { locale } = useParams();

  // Initialize state with server-provided data to prevent hydration mismatch
  const [blogs, setBlogs] = useState(() =>
    resolveImageUrls(initialData.blogs || []),
  );
  const [projects, setProjects] = useState(() =>
    resolveImageUrls(initialData.projects || []),
  );
  const [siteConfig, setSiteConfig] = useState(initialData.siteConfig || null);
  const [allProjectImages, setAllProjectImages] = useState(() =>
    resolveImageUrls(initialData.allProjectImages || []),
  );
  const [loading, setLoading] = useState(!initialData.blogs); // Only loading if no initial data

  const [selectedLanguage, setSelectedLanguage] = useState(() => {
    if (typeof window === "undefined") return "fr";
    try {
      return localStorage.getItem("admin_selected_language") || "fr";
    } catch (_e) {
      return "fr";
    }
  });

  // 1. Fetching Function l-ga3 l-tables
  const fetchData = useCallback(async () => {
    setLoading(true);

    try {
      const responses = await Promise.all([
        fetch(`/api/blog-posts?locale=${locale || ""}&limit=1000`),
        fetch(`/api/projects?locale=${locale || ""}`),
        fetch("/api/site-config"),
        fetch("/api/project-images"),
      ]);
      const [blogsResponse, projectsResponse, configResponse, imagesResponse] =
        await Promise.all(
          responses.map(async (response) => {
            const result = await response.json();
            if (!response.ok) {
              throw new Error(
                result.error || `Request failed: ${response.status}`,
              );
            }
            return result;
          }),
        );
      const blogsData = blogsResponse.blogs || [];
      const projectsData = projectsResponse.data?.projects || [];
      const imagesData = imagesResponse || [];
      const projectsWithImages = projectsData.map((project) => ({
        ...project,
        images: imagesData.filter((image) => image.project_id === project.id),
      }));

      setBlogs(resolveImageUrls(blogsData));
      setProjects(resolveImageUrls(projectsWithImages));
      setSiteConfig(configResponse);
      setAllProjectImages(
        imagesData.map((img) => ({
          ...img,
          image_url: resolveImageUrls(img.image_url.replace(/^"|"$/g, "")),
        })),
      );
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    fetchData().catch((error) =>
      console.error("Unable to refresh application data:", error),
    );
  }, [fetchData]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem("admin_selected_language", selectedLanguage);
    } catch (_e) {
      // ignore
    }
  }, [selectedLanguage]);

  // 2. Add Comment (Table: comments)
  const addComment = async (commentData) => {
    try {
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(commentData),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to submit comment");
      }
      return { data: [data], error: null };
    } catch (error) {
      console.error("Error adding comment:", error);
      return { data: null, error };
    }
  };

  // 3. Send Message (Table: messages)
  const sendMessage = async (messageData) => {
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(messageData),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to send message");
      }
      return { data, error: null };
    } catch (error) {
      console.error("Error sending message:", error);
      return { data: null, error };
    }
  };

  // Memoize the context value to prevent unnecessary re-renders
  const contextValue = useMemo(
    () => ({
      blogs,
      projects,
      siteConfig,
      allProjectImages,
      loading,
      selectedLanguage,
      setSelectedLanguage,
      addComment,
      sendMessage,
      refreshData: fetchData,
    }),
    [
      blogs,
      projects,
      siteConfig,
      allProjectImages,
      loading,
      selectedLanguage,
      setSelectedLanguage,
      addComment,
      sendMessage,
      fetchData,
    ],
  );

  return (
    <AppDataContext.Provider value={contextValue}>
      {children}
    </AppDataContext.Provider>
  );
};

export const useAppData = () => useContext(AppDataContext);
