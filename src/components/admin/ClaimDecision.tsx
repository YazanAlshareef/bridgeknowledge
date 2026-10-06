"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export interface ClaimDecisionProps {
  claimId: string;
  labels: {
    approve: string;
    reject: string;
    saving: string;
    failed: string;
  };
}

/**
 * Approve or reject one school claim. Refreshes the page from the server
 * afterwards, so the list shows what was actually stored.
 */
export function ClaimDecision({ claimId, labels }: ClaimDecisionProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approve" | "reject") {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/school-claims/${claimId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!response.ok) {
        setError(labels.failed);
        return;
      }
      router.refresh();
    } catch {
      setError(labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={pending} onClick={() => decide("approve")}>
        {pending ? labels.saving : labels.approve}
      </Button>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => decide("reject")}
      >
        {labels.reject}
      </Button>
      {error && (
        <p role="alert" className="text-ink flex items-start gap-2 text-sm">
          <Icon
            name="alert-triangle"
            size={18}
            className="text-danger mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
