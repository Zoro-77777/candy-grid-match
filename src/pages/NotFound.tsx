import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <main className="mx-auto max-w-sm space-y-3 px-4 py-10 text-center">
      <h1 className="text-2xl font-semibold">That stall isn't here</h1>
      <p className="text-sm text-muted-foreground">The page you were looking for doesn't exist.</p>
      <Link to="/" className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 font-semibold text-accent-foreground">
        Back to Gem Harvest
      </Link>
    </main>
  );
}
