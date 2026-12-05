import { apiRequest } from "@/services/api-client";
import type { ApiUser } from "@/types/api";

type LoginResponse = {
  success: boolean;
  message: string;
  data: { user: ApiUser };
};

type MeResponse = {
  success: boolean;
  message: string;
  user: {
    userId: string;
    name: string;
    email: string;
    role: ApiUser["role"];
    permissions?: string[];
  };
};

// The backend keeps the session in an httpOnly cookie, so no token is stored
// or read by frontend code.
export async function loginWithCredentials(
  email: string,
  password: string,
): Promise<ApiUser> {
  const response = await apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return response.data.user;
}

export async function fetchCurrentUser(): Promise<ApiUser> {
  const { user } = await apiRequest<MeResponse>("/auth/me");
  return {
    id: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.permissions ?? [],
  } as ApiUser;
}

export async function logoutRequest(): Promise<void> {
  await apiRequest("/auth/logout", { method: "POST" });
}
