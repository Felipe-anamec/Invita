import { redirect } from "next/navigation";
import { getUserProfile } from "@/app/actions/profile";
import ProfileClient from "./ProfileClient";
import { getChannelConfig } from "@/lib/config";

export const metadata = {
  title: "Ajustes del perfil",
  description: "Gestiona tu cuenta de Invita.",
};

export default async function ProfilePage() {
  const [profile, channelConfig] = await Promise.all([getUserProfile(), getChannelConfig()]);

  if (!profile) {
    redirect("/auth/sign-in");
  }

  return <ProfileClient initialProfile={profile} channelConfig={channelConfig} />;
}
