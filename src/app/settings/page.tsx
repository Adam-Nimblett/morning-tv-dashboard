import { getBoard } from "@/lib/board";
import { SettingsForm } from "@/components/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  try {
    const board = await getBoard();
    return <SettingsForm initial={board} />;
  } catch (error) {
    console.error("settings page failed", error instanceof Error ? error.message : "error");
    return <main className="boot-error">Settings are unavailable.</main>;
  }
}
