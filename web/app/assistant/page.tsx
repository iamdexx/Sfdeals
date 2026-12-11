import type { Metadata } from "next";
import { ButtonLink, EmptyState } from "@/components/ui.tsx";

export const metadata: Metadata = { title: "Assistant" };

// Phase 2 slot: the chat UI and its server route (app/api/chat) land here. No model is called in phase 1.
export default function Assistant() {
  return (
    <div className="mx-auto max-w-2xl pt-6">
      <EmptyState icon="✦" title="Assistant coming soon" action={<ButtonLink href="/">Browse deals</ButtonLink>}>
        Ask about any deal, market or question and get answers in plain English. We&apos;re building it now.
      </EmptyState>
    </div>
  );
}
