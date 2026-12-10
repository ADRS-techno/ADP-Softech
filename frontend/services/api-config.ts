// Single source for the backend address. Set NEXT_PUBLIC_API_URL in
// .env.local (see .env.example).
const configuredUrl =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "") ||
  "http://localhost:5000";

export const API_ORIGIN = configuredUrl.replace(/\/api$/, "");
export const API_BASE_URL = `${API_ORIGIN}/api`;
