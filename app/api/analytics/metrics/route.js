import { NextResponse } from "next/server";
import { getAnalyticsMetrics } from "@/controllers/analyticsController";
import { requireAdminAuth } from "@/lib/auth";

// Standardized error response format
const errorResponse = (message, status = 400, details = null) => {
  return NextResponse.json(
    {
      success: false,
      error: message,
      details: details,
      timestamp: new Date().toISOString(),
    },
    { status },
  );
};

// Success response format
const successResponse = (data, status = 200) => {
  return NextResponse.json(
    {
      success: true,
      data: data,
      timestamp: new Date().toISOString(),
    },
    { status },
  );
};

export async function GET(request) {
  const auth = await requireAdminAuth(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "30d";

    console.log("GET /api/analytics/metrics called with period:", period);
    const data = await getAnalyticsMetrics(period);
    console.log("Analytics metrics fetched successfully");
    return successResponse(data);
  } catch (error) {
    console.error("Error fetching analytics metrics:", error);
    return errorResponse("Failed to fetch analytics metrics", 500, {
      originalError: error.message,
      stack: error.stack,
    });
  }
}
