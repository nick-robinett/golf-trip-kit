import { ImageResponse } from "next/og";
import { fetchSettings } from "@/lib/settings-server";
import { FlagIcon } from "@/lib/icon";

// The browser-tab icon: the trip's logo, or the flag mark in the trip's colors.
export const size = { width: 64, height: 64 };
export const contentType = "image/png";
export const revalidate = 60;

export default async function Icon() {
  const { theme } = await fetchSettings();
  return new ImageResponse(<FlagIcon theme={theme} px={64} round />, size);
}
