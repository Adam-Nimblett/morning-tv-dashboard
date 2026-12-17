import type { BackdropId } from "@/lib/types";

export function Backdrop({ id }: { id: BackdropId }) {
  return (
    <>
      <div className={`bg ${id}`} />
      <div className="shade" />
      <div className="grain" />
    </>
  );
}
