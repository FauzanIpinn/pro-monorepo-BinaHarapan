import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const metadata: Metadata = {
  title: "Verifikasi Admin",
};

export default function AdminDashboardPage() {
  return <AdminDashboardClient />;
}
