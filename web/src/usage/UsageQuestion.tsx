import { useState } from "react";
import { useApi } from "../app/context";
import { ErrorNotice } from "../app/Status";
import { OutlineButton } from "../design/Buttons";
import type { SetupState } from "../api/types";
import { t } from "../strings";
import "./usage.css";

/**
 * "Share usage statistics?" with its two answers, Share and No thanks, side by side and alike: neither is the default,
 * so a person answers by choosing one, and either one moves on. Asked in setup and, once, on a card for a copy set up
 * before the question existed; Settings › Updates has the same answer as a switch. Until it is answered nothing is sent.
 */
export function UsageButtons({ onAnswered, busyWith }: { onAnswered: (state: SetupState) => void; busyWith?: boolean }) {
  const client = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  async function answer(share: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      onAnswered(await client.setUsageSharing(share));
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }
  const off = busy || busyWith === true;
  return (
    <>
      <div className="us-answers">
        <OutlineButton disabled={off} onClick={() => void answer(true)}>
          {t("usageStats.share")}
        </OutlineButton>
        <OutlineButton disabled={off} onClick={() => void answer(false)}>
          {t("usageStats.noThanks")}
        </OutlineButton>
      </div>
      <ErrorNotice error={error} />
    </>
  );
}
