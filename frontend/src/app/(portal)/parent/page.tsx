import type { Metadata } from "next";
import { ParentPortalClient } from "@/components/parent/ParentPortalClient";

export const metadata: Metadata = {
  title: "Portal Orang Tua",
};

export default function ParentPortalPage() {
  return <ParentPortalClient />;
}
