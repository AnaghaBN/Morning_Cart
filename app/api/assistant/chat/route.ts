import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAssistantEnabled } from "@/lib/assistant/config";
import { runAssistantMessage } from "@/lib/assistant/runner";
import { getCustomerId } from "@/lib/http/customer-id";

export const runtime = "nodejs";

const bodySchema = z.object({
  threadId: z.string().uuid().optional(),
  message: z.string().min(1).max(4000),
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
    const threadId = body.threadId ?? randomUUID();
    const result = await runAssistantMessage(
      threadId,
      customerId,
      body.message.trim(),
    );
    return NextResponse.json(result);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "assistant_failed" }, { status: 500 });
  }
}