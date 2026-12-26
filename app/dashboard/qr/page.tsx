import { redirect } from "next/navigation";

/** QR codes used to live here. Now every link has its own. */
export default function OldQrPage() {
  redirect("/dashboard/links");
}
