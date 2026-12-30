import { NextRequest } from "next/server";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getCustomerId(request: NextRequest): string | null {
  const header = request.headers.get("x-customer-id");
  if (!header || !UUID_RE.test(header)) return null;
  return header;
}

export function requireCustomerId(request: NextRequest): string | null {
  return getCustomerId(request);
}