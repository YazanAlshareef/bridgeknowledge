"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/locale";
import type {
  AiAgentControlState,
  AiAgentImplementationStatus,
} from "@/server/domain/ai-agents";
import type { ControlOutcome } from "@/server/services/ai-agent-registry.service";

import { AGENTS_COPY } from "./agents-copy";
import { postJson } from "./post-json";

type Asking = "pause" | "disable" | null;

/**
 * Pause, resume, disable and enable.
 *
 * What it shows afterwards is the BACKEND's own word (`outcome`), not what was
 * asked: a requested pause says it is requested, and a disable with work still
 * running says that work was not stopped. Nothing here claims an agent has
 * stopped until the server said so.
 */
export function AgentControls({
  agentKey,
  agentName,
  implementationStatus,
  controlState,
  locale,
}: {
  agentKey: string;
  agentName: string;
  implementationStatus: AiAgentImplementationStatus;
  controlState: AiAgentControlState;
  locale: Locale;
}) {
  const copy = AGENTS_COPY[locale].controlsUi;
  const router = useRouter();
  const [asking, setAsking] = useState<Asking>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);

  async function run(action: "pause" | "resume" | "disable" | "enable") {
    if (pending) return;
    setPending(action);
    setMessage(null);
    const result = await postJson<{ outcome: ControlOutcome }>(
      `/api/v1/admin/agents/${agentKey}/control`,
      { action },
    );
    setPending(null);
    setAsking(null);
    if (!result.ok) {
      setMessage({ text: copy.failed, failed: true });
      return;
    }
    setMessage({ text: copy.outcome[result.data.outcome], failed: false });
    router.refresh();
  }

  const disabled = implementationStatus === "disabled";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {disabled ? (
          <Button
            variant="secondary"
            loading={pending === "enable"}
            onClick={() => run("enable")}
          >
            {copy.enable}
          </Button>
        ) : (
          <>
            {controlState === "active" ? (
              <Button variant="secondary" onClick={() => setAsking("pause")}>
                {copy.pause}
              </Button>
            ) : (
              <Button
                variant="secondary"
                loading={pending === "resume"}
                onClick={() => run("resume")}
              >
                {copy.resume}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setAsking("disable")}>
              {copy.disable}
            </Button>
          </>
        )}
      </div>
      <p className="text-ink-muted mt-2 text-sm">
        {disabled
          ? copy.enableNote
          : controlState === "active"
            ? ""
            : copy.resumeNote}
      </p>

      {/* The one place the backend's answer is written down. */}
      <p
        role="status"
        className={
          message ? "text-ink mt-3 flex items-start gap-2 text-sm" : "sr-only"
        }
      >
        {message && (
          <>
            <Icon
              name={message.failed ? "alert-triangle" : "info"}
              size={18}
              className={
                message.failed
                  ? "text-danger mt-0.5 shrink-0"
                  : "text-accent mt-0.5 shrink-0"
              }
            />
            <span>{message.text}</span>
          </>
        )}
      </p>

      <Dialog
        open={asking !== null}
        onClose={() => !pending && setAsking(null)}
        locale={locale}
        title={asking === "disable" ? copy.disableTitle : copy.pauseTitle}
        description={asking === "disable" ? copy.disableBody : copy.pauseBody}
      >
        <p className="text-ink mt-1 text-sm font-medium">
          <bdi>{agentName}</bdi>
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={() => setAsking(null)}>
            {copy.cancel}
          </Button>
          <Button
            loading={pending !== null}
            onClick={() => run(asking === "disable" ? "disable" : "pause")}
          >
            {pending
              ? copy.saving
              : asking === "disable"
                ? copy.disable
                : copy.pause}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
