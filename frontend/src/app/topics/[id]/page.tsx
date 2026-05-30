import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import TopicDetailPageInner from "./topic-detail-page";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-6">
          <Skeleton className="h-48" />
        </div>
      }
    >
      <TopicDetailPageInner />
    </Suspense>
  );
}
