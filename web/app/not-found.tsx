import { ButtonLink, EmptyState } from "@/components/ui.tsx";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl pt-6">
      <EmptyState icon="?" title="We couldn't find that page" action={<><ButtonLink href="/">Go home</ButtonLink><ButtonLink href="/deals?pick=1" variant="secondary">All markets</ButtonLink></>}>
        The deal may have dropped off the list after the latest update.
      </EmptyState>
    </div>
  );
}
