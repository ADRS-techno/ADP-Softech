import { LoginScreen } from "@/components/auth/login-screen";

export const instant = false;

export default function SuperAdminLoginPage() {
  return <LoginScreen portal="super-admin" />;
}
