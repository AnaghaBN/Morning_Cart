import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAssistantEnabled } from "@/lib/assistant/config";
import { resumeAssistantOrder } from "@/lib/assistant/runner";
import { getCustomerId } from "@/lib/http/customer-id";

export const runtime = "nodejs";

const bodySchema = z.object({
  threadId: z.string().uuid(),
  approved: z.boolean(),
  email: z.string().email().optional(),
});

export async function POST(request: NextRequest) {
  if (!isAssistantEnabled()) {
    return NextResponse.json({ error: "assistant_disabled" }, { status: 503 });
  }

  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json({ error: "missing_customer_id" }, { status: 400 });
  }

  try {
    const body = bodySchema.parse(await request.json());
    const result = await resumeAssistantOrder(
      body.threadId,
      body.approved,
      body.email,
    );
    return NextResponse.json(result);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "assistant_resume_failed" }, { status: 500 });
  }
}