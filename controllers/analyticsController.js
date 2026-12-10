import { getDatabase } from "@/lib/db";

const getDateRange = (period) => {
  const ranges = {
    "7d": { days: 7, label: "7 Days" },
    "30d": { days: 30, label: "30 Days" },
    "3m": { days: 90, label: "3 Months" },
    "1y": { days: 365, label: "1 Year" },
  };
  const range = ranges[period] || ranges["30d"];
  const endDate = new Date();
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - range.days);
  return { startDate, endDate, label: range.label };
};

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

const getPeriodCounts = async (sql, start, end) => {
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

const getProjectCategoryData = async (sql, start, end) => {
  const rows = await sql`
    SELECT category, count(*)::integer AS count
    FROM projects p
    CROSS JOIN LATERAL unnest(p.categories) AS category
    WHERE p.created_at >= ${start} AND p.created_at <= ${end}
    GROUP BY category
    ORDER BY category
  `;
  const total = rows.reduce((sum, row) => sum + row.count, 0) || 1;
  return rows.map(({ category, count }) => ({
    category,
    count,
    percentage: ((count / total) * 100).toFixed(1),
  }));
};

const getCategoriesResponse = (categoryData) => ({
  data: categoryData,
  labels: categoryData.map(({ category }) => category),
  values: categoryData.map(({ count }) => count),
});

export const getAnalyticsOverview = async (period = "30d") => {
  const sql = getDatabase();
  const { startDate, endDate, label } = getDateRange(period);
  const previousStart = new Date(startDate);
  previousStart.setTime(
    previousStart.getTime() - (endDate.getTime() - startDate.getTime()),
  );
  const [totals] = await sql`
    SELECT
      (SELECT count(*)::integer FROM projects) AS projects,
      (SELECT count(*)::integer FROM blog_posts) AS blog_posts,
      (SELECT count(*)::integer FROM comments) AS comments,
      (SELECT count(*)::integer FROM messages) AS messages,
      (SELECT count(*)::integer FROM admins) AS admins
  `;
  const [current, previous] = await Promise.all([
    getPeriodCounts(sql, startDate, endDate),
    getPeriodCounts(sql, previousStart, startDate),
  ]);
  const growth = (currentValue, previousValue) =>
    previousValue === 0
      ? currentValue > 0
        ? 100
        : 0
      : ((currentValue - previousValue) / previousValue) * 100;
  const contentCurrent = current.projects + current.blog_posts;
  const contentPrevious = previous.projects + previous.blog_posts;
  const engagementCurrent = current.comments + current.messages;
  const engagementPrevious = previous.comments + previous.messages;

  return {
    period: label,
    dateRange: {
      start: startDate.toISOString().split("T")[0],
      end: endDate.toISOString().split("T")[0],
    },
    metrics: {
      totalContent: {
        value: totals.projects + totals.blog_posts,
        currentPeriod: contentCurrent,
        previousPeriod: contentPrevious,
        growthRate: growth(contentCurrent, contentPrevious),
      },
      totalEngagement: {
        value: totals.comments + totals.messages,
        currentPeriod: engagementCurrent,
        previousPeriod: engagementPrevious,
        growthRate: growth(engagementCurrent, engagementPrevious),
      },
      totalProjects: {
        value: totals.projects,
        currentPeriod: current.projects,
        previousPeriod: previous.projects,
        growthRate: growth(current.projects, previous.projects),
      },
      totalBlogPosts: {
        value: totals.blog_posts,
        currentPeriod: current.blog_posts,
        previousPeriod: previous.blog_posts,
        growthRate: growth(current.blog_posts, previous.blog_posts),
      },
    },
  };
};

export const getAnalyticsCategories = async (period = "30d") => {
  const sql = getDatabase();
  const { startDate, endDate, label } = getDateRange(period);
  const categoryData = await getProjectCategoryData(sql, startDate, endDate);
  return {
    period: label,
    dateRange: {
      start: startDate.toISOString().split("T")[0],
      end: endDate.toISOString().split("T")[0],
    },
    categories: getCategoriesResponse(categoryData),
  };
};

export const getAnalyticsCharts = async (
  period = "30d",
  _chartType = "all",
) => {
  const sql = getDatabase();
  const { startDate, endDate, label } = getDateRange(period);
  const daysDiff = Math.ceil((endDate - startDate) / 86400000);
  const intervalDays = daysDiff > 30 ? 7 : 1;
  const interval = `${intervalDays} days`;
  const rows = await sql`
    WITH buckets AS (
      SELECT generate_series(
        ${startDate}::timestamptz,
        ${endDate}::timestamptz,
        ${interval}::interval
      ) AS bucket
    )
    SELECT
      bucket,
      (SELECT count(*)::integer FROM projects
       WHERE created_at >= bucket AND created_at < bucket + ${interval}::interval) AS projects,
      (SELECT count(*)::integer FROM blog_posts
       WHERE created_at >= bucket AND created_at < bucket + ${interval}::interval) AS blog_posts,
      (SELECT count(*)::integer FROM comments
       WHERE created_at >= bucket AND created_at < bucket + ${interval}::interval) AS comments,
      (SELECT count(*)::integer FROM messages
       WHERE created_at >= bucket AND created_at < bucket + ${interval}::interval) AS messages
    FROM buckets
    ORDER BY bucket
  `;
  const timeBasedData = rows.map((row) => {
    const date = new Date(row.bucket);
    return {
      date: date.toISOString().split("T")[0],
      label:
        intervalDays > 1
          ? `Week of ${date.toLocaleDateString()}`
          : date.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            }),
      projects: row.projects,
      blogPosts: row.blog_posts,
      comments: row.comments,
      messages: row.messages,
      total: row.projects + row.blog_posts + row.comments + row.messages,
    };
  });
  const [categoryData, popularProjects, popularBlogPosts] = await Promise.all([
    getProjectCategoryData(sql, startDate, endDate),
    sql`SELECT id, title, created_at FROM projects ORDER BY created_at DESC LIMIT 5`,
    sql`SELECT id, title, created_at FROM blog_posts ORDER BY created_at DESC LIMIT 5`,
  ]);

  return {
    period: label,
    timeSeries: {
      data: timeBasedData,
      labels: timeBasedData.map(({ label: pointLabel }) => pointLabel),
      datasets: {
        projects: timeBasedData.map(({ projects }) => projects),
        blogPosts: timeBasedData.map(({ blogPosts }) => blogPosts),
        comments: timeBasedData.map(({ comments }) => comments),
        messages: timeBasedData.map(({ messages }) => messages),
        total: timeBasedData.map(({ total }) => total),
      },
    },
    categories: getCategoriesResponse(categoryData),
    contentPerformance: {
      popularProjects: popularProjects.map((project) => ({
        id: project.id,
        title: project.title,
        createdAt: project.created_at,
        timeAgo: formatTimeAgo(project.created_at),
      })),
      popularBlogPosts: popularBlogPosts.map((post) => ({
        id: post.id,
        title: post.title,
        createdAt: post.created_at,
        timeAgo: formatTimeAgo(post.created_at),
      })),
    },
  };
};

export const getAnalyticsMetrics = async (period = "30d") => {
  const sql = getDatabase();
  const { startDate, endDate, label } = getDateRange(period);
  const activities = await sql`
    SELECT created_at, 'project' AS type FROM projects
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
    UNION ALL
    SELECT created_at, 'blog' AS type FROM blog_posts
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
    UNION ALL
    SELECT created_at, 'comment' AS type FROM comments
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
  `;
  const hourlyActivity = new Array(24).fill(0);
  const dailyActivity = new Array(7).fill(0);
  const typeCounts = { project: 0, blog: 0, comment: 0 };
  for (const activity of activities) {
    const date = new Date(activity.created_at);
    hourlyActivity[date.getHours()] += 1;
    dailyActivity[date.getDay()] += 1;
    typeCounts[activity.type] += 1;
  }
  const totalItems = activities.length;
  const dayCount = Math.ceil((endDate - startDate) / 86400000);
  const dayNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  return {
    period: label,
    summary: {
      totalActivities: totalItems,
      avgDailyActivity: Math.round((totalItems / dayCount) * 10) / 10,
      peakHour: `${hourlyActivity.indexOf(Math.max(...hourlyActivity))}:00`,
      peakDay: dayNames[dailyActivity.indexOf(Math.max(...dailyActivity))],
      contentBreakdown: {
        projects: typeCounts.project,
        blogPosts: typeCounts.blog,
        comments: typeCounts.comment,
      },
    },
    activityPatterns: {
      hourly: hourlyActivity.map((count, hour) => ({
        hour: `${hour}:00`,
        count,
      })),
      daily: dailyActivity.map((count, day) => ({ day: dayNames[day], count })),
    },
    trends: { hourlyActivity, dailyActivity },
  };
};

export const getAnalyticsSummary = async (period = "30d") => {
  const sql = getDatabase();
  const { startDate, endDate, label } = getDateRange(period);
  const previousStart = new Date(startDate);
  previousStart.setTime(
    previousStart.getTime() - (endDate.getTime() - startDate.getTime()),
  );
  const recent = await Promise.all([
    sql`
      SELECT id, title, created_at FROM projects
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
      ORDER BY created_at DESC LIMIT 10
    `,
    sql`
      SELECT id, title, created_at FROM blog_posts
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
      ORDER BY created_at DESC LIMIT 10
    `,
    sql`
      SELECT id, name AS author_name, created_at FROM comments
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
      ORDER BY created_at DESC LIMIT 10
    `,
    sql`
      SELECT id, name, created_at FROM messages
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
      ORDER BY created_at DESC LIMIT 10
    `,
  ]);
  const previous = await getPeriodCounts(sql, previousStart, startDate);
  const growth = (current, before) =>
    before === 0
      ? current > 0
        ? 100
        : 0
      : Math.round(((current - before) / before) * 100);
  const [projects, blogPosts, comments, messages] = recent;

  return {
    period: label,
    dateRange: {
      start: startDate.toISOString().split("T")[0],
      end: endDate.toISOString().split("T")[0],
    },
    summary: {
      newProjects: {
        value: projects.length,
        growth: growth(projects.length, previous.projects),
      },
      newBlogPosts: {
        value: blogPosts.length,
        growth: growth(blogPosts.length, previous.blog_posts),
      },
      newComments: {
        value: comments.length,
        growth: growth(comments.length, previous.comments),
      },
      newMessages: {
        value: messages.length,
        growth: growth(messages.length, previous.messages),
      },
    },
    recentActivity: {
      projects: projects.map((project) => ({
        id: project.id,
        title: project.title,
        timeAgo: formatTimeAgo(project.created_at),
        type: "project",
      })),
      blogPosts: blogPosts.map((post) => ({
        id: post.id,
        title: post.title,
        timeAgo: formatTimeAgo(post.created_at),
        type: "blog",
      })),
      comments: comments.map((comment) => ({
        id: comment.id,
        author: comment.author_name,
        timeAgo: formatTimeAgo(comment.created_at),
        type: "comment",
      })),
      messages: messages.map((message) => ({
        id: message.id,
        author: message.name,
        timeAgo: formatTimeAgo(message.created_at),
        type: "message",
      })),
    },
  };
};
