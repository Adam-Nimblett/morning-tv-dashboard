import { getBoard } from "@/lib/board";
import { Dashboard } from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export default async function Page() {
  try {
    const board = await getBoard();
    return <Dashboard initial={board} />;
  } catch (error) {
    console.error("board page failed", error instanceof Error ? error.message : "error");
    return <main className="boot-error">The board is unavailable.</main>;
  }
}
