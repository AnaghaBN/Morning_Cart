import Link from "next/link";

export function AssistantNavLink() {
  if (process.env.NEXT_PUBLIC_ASSISTANT_ENABLED !== "true") return null;
  return (
    <Link href="/assistant" className="text-amber-800">
      Assistant
    </Link>
  );
}