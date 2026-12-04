import { redirect } from "next/navigation";

export const instant = false;

export default function SuperAdminIndexPage() {
  redirect("/super-admin/dashboard");
}
