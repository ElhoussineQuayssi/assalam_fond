import { NextResponse } from "next/server";
import { getDashboardMetrics } from "@/controllers/dashboardController";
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
    console.log("GET /api/dashboard/metrics called");
    const data = await getDashboardMetrics();
    console.log("Dashboard metrics fetched successfully:", data);
    return successResponse(data);
  } catch (error) {
    console.error("Error fetching dashboard metrics:", error);
    return errorResponse("Failed to fetch dashboard metrics", 500, {
      originalError: error.message,
      stack: error.stack,
    });
  }
}
