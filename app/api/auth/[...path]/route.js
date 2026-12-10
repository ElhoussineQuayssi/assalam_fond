import { NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";

const blockedSignUp = (request, context) =>
  request.method === "POST" &&
  context.params.then(({ path = [] }) => path.join("/") === "sign-up/email");

function createHandler(method) {
  return async (request, context) => {
    if (await blockedSignUp(request, context)) {
      return NextResponse.json(
        { message: "Account creation requires a valid admin invitation." },
        { status: 403 },
      );
    }

    return getNeonAuth().handler()[method](request, context);
  };
}

export const GET = createHandler("GET");
export const POST = createHandler("POST");
export const PUT = createHandler("PUT");
export const PATCH = createHandler("PATCH");
export const DELETE = createHandler("DELETE");
