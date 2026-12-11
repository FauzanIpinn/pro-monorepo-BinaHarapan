import { redirect } from "next/navigation";
import { readAuthCookies } from "@/lib/auth-cookie";
import { roleHomePath } from "@/lib/format";

export default async function HomePage() {
  const { token, role } = await readAuthCookies();

  if (token && role) {
    redirect(roleHomePath(role));
  }

  redirect("/login");
}
