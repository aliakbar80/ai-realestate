import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl p-5 pt-20">
      <EmptyState title="صفحه پیدا نشد" description="نشانی را بررسی کن یا از خانه شروع کن." action={<ButtonLink href="/">بازگشت به خانه</ButtonLink>} />
    </div>
  );
}
