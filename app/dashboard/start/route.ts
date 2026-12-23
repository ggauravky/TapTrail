import { redirect } from "next/navigation";
import { adminEmail } from "@/lib/admin/access";
import { requireUserId } from "@/lib/auth";

/** Where people land after signing in: admins at /admin, everyone else at their links. */
export async function GET() {
  const userId = await requireUserId();
  redirect((await adminEmail(userId)) ? "/admin" : "/dashboard");
}
