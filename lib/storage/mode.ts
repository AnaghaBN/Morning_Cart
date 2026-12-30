/** Use file-backed JSON in `data/` when STORAGE=json or when no DATABASE_URL is set. */
export function useJsonStorage(): boolean {
  if (process.env.STORAGE === "postgres") return false;
  if (process.env.STORAGE === "json") return true;
  return !process.env.DATABASE_URL;
}