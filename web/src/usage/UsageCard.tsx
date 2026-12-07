import { useId } from "react";
import { useLocation } from "react-router";
import { useApi } from "../app/context";
import { useLoad } from "../app/useLoad";
import { needsSetup, usageUnanswered } from "../firstrun/rules";
import { t } from "../strings";
import { UsageButtons } from "./UsageQuestion";

/**
 * The one-time card for a copy set up before "Share usage statistics?" was a step: the same words and the same two
 * answers, in a corner, never in the way. It shows until one is chosen; nothing is sent until then.
 */
export function UsageCard() {
  const client = useApi();
  const { pathname } = useLocation();
  const heading = useId();
  const setup = useLoad(() => client.setup(), [client]);
  const state = setup.data;
  if (!state || !usageUnanswered(state) || needsSetup(state) || pathname.startsWith("/welcome")) return null;
  return (
    <aside className="us-card" aria-labelledby={heading}>
      <h2 id={heading}>{t("usageStats.title")}</h2>
      <p>{t("usageStats.body")}</p>
      <UsageButtons onAnswered={(next) => setup.set(next)} />
    </aside>
  );
}
