import { Skeleton } from "@/components/ui/states";

export default function Loading() {
  return (
    <div className="mx-auto max-w-xl p-5">
      <Skeleton />
    </div>
  );
}
