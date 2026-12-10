import type { Metadata } from "next";
import { ProfilePage } from "@/components/ProfilePage";

export const metadata: Metadata = { title: "차량·기기 | PSI Studio" };

export default function MyProfilePage() {
  return <ProfilePage />;
}
