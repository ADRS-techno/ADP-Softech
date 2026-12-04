import { LoginScreen } from "@/components/auth/login-screen";

export const instant = false;

export default function AdminLoginPage() {
  return <LoginScreen portal="admin" />;
}
