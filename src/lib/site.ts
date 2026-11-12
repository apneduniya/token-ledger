export const site = {
  title: "Token Ledger",
  owner: process.env.NEXT_PUBLIC_OWNER ?? "Adarsh",
  handle: process.env.NEXT_PUBLIC_HANDLE ?? "@thatsmeadarsh",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  description: "Tokens processed by Claude Code and Codex: volume, models, cost, cache and working rhythm.",
};
