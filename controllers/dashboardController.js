import { getDatabase } from "@/lib/db";

const formatTimeAgo = (dateString) => {
  const diffInMs = Date.now() - new Date(dateString).getTime();
  const diffInMinutes = Math.floor(diffInMs / 60000);
  const diffInHours = Math.floor(diffInMs / 3600000);
  const diffInDays = Math.floor(diffInMs / 86400000);
  if (diffInMinutes < 60) {
    return `${diffInMinutes} minute${diffInMinutes !== 1 ? "s" : ""} ago`;
  }
  if (diffInHours < 24) {
    return `${diffInHours} hour${diffInHours !== 1 ? "s" : ""} ago`;
  }
  return `${diffInDays} day${diffInDays !== 1 ? "s" : ""} ago`;
};

export const getDashboardMetrics = async () => {
  const sql = getDatabase();
  const [counts] = await sql`
    SELECT
      (SELECT count(*)::integer FROM projects) AS projects,
      (SELECT count(*)::integer FROM blog_posts) AS blog_posts,
      (SELECT count(*)::integer FROM comments) AS comments,
      (SELECT count(*)::integer FROM messages) AS messages,
      (SELECT count(*)::integer FROM admins) AS admins,
      (SELECT count(*)::integer FROM project_images) AS project_images
  `;
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const [recentProjects, recentBlogPosts, recentComments, recentMessages] =
    await Promise.all([
      sql`
        SELECT id, title, created_at FROM projects
        WHERE created_at >= ${sevenDaysAgo}
        ORDER BY created_at DESC LIMIT 5
      `,
      sql`
        SELECT id, title, created_at FROM blog_posts
        WHERE created_at >= ${sevenDaysAgo}
        ORDER BY created_at DESC LIMIT 5
      `,
      sql`
        SELECT id, name AS author_name, created_at, post_id FROM comments
        WHERE created_at >= ${sevenDaysAgo}
        ORDER BY created_at DESC LIMIT 5
      `,
      sql`
        SELECT id, name, email, created_at FROM messages
        WHERE created_at >= ${sevenDaysAgo}
        ORDER BY created_at DESC LIMIT 5
      `,
    ]);

  const dailyActivity = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);
    const dayCounts = await getDayCounts(sql, startOfDay, endOfDay);
    dailyActivity.push({
      date: date.toISOString().split("T")[0],
      projects: dayCounts.projects,
      blogPosts: dayCounts.blog_posts,
      comments: dayCounts.comments,
      messages: dayCounts.messages,
    });
  }

  const activities = [
    ...recentProjects.map((project) => ({
      id: project.id,
      activity: `New project created: ${project.title}`,
      user: "Admin",
      time: formatTimeAgo(project.created_at),
      timestamp: project.created_at,
      status: "Success",
      type: "project",
    })),
    ...recentBlogPosts.map((post) => ({
      id: post.id,
      activity: `Blog post published: ${post.title}`,
      user: "Admin",
      time: formatTimeAgo(post.created_at),
      timestamp: post.created_at,
      status: "Success",
      type: "blog",
    })),
    ...recentComments.map((comment) => ({
      id: comment.id,
      activity: `New comment from ${comment.author_name}`,
      user: comment.author_name,
      time: formatTimeAgo(comment.created_at),
      timestamp: comment.created_at,
      status: "Review",
      type: "comment",
    })),
    ...recentMessages.map((message) => ({
      id: message.id,
      activity: `Contact message from ${message.name}`,
      user: message.name,
      time: formatTimeAgo(message.created_at),
      timestamp: message.created_at,
      status: "Pending",
      type: "message",
    })),
  ];
  const recentActivities = activities
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 10)
    .map(({ timestamp, ...activity }) => activity);

  return {
    counts: {
      totalProjects: counts.projects,
      totalBlogPosts: counts.blog_posts,
      totalComments: counts.comments,
      totalMessages: counts.messages,
      totalAdmins: counts.admins,
      totalProjectImages: counts.project_images,
    },
    recentActivities,
    dailyActivity,
    summary: {
      totalItems:
        counts.projects + counts.blog_posts + counts.comments + counts.messages,
      activeContent: counts.projects + counts.blog_posts,
      userInteractions: counts.comments + counts.messages,
    },
  };
};

const getDayCounts = async (sql, start, end) => {
  const [counts] = await sql`
    SELECT
      (SELECT count(*)::integer FROM projects
       WHERE created_at >= ${start} AND created_at <= ${end}) AS projects,
      (SELECT count(*)::integer FROM blog_posts
       WHERE created_at >= ${start} AND created_at <= ${end}) AS blog_posts,
      (SELECT count(*)::integer FROM comments
       WHERE created_at >= ${start} AND created_at <= ${end}) AS comments,
      (SELECT count(*)::integer FROM messages
       WHERE created_at >= ${start} AND created_at <= ${end}) AS messages
  `;
  return counts;
};
