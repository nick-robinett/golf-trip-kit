import { ImageResponse } from "next/og";
import { fetchSettings } from "@/lib/settings-server";
import { FlagIcon } from "@/lib/icon";

// Home-screen icon for iPhones: the trip's logo, or the flag mark in the trip's colors.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export const revalidate = 60;

export default async function AppleIcon() {
  const { theme } = await fetchSettings();
  return new ImageResponse(<FlagIcon theme={theme} px={180} />, size);
}
