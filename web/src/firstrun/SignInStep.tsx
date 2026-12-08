import { useEffect, useRef, useState, type ReactNode } from "react";
import { errorText, isApiError } from "../api/errors";
import type { AgentSignInState, Provider } from "../api/types";
import { useApi } from "../app/context";
import { useLoad } from "../app/useLoad";
import { CopyButton, OutlineButton } from "../design/Buttons";
import { t } from "../strings";

/** How often a sign-in that is waiting for the browser is asked how it is going. */
const POLL_MS = 2000;

/**
 * Signing in to an installed agent: a button that has the launcher start the agent's own sign-in, which opens the
 * browser and ends by itself (cli/signin.ts). An agent that can sign in to one of several accounts offers each as its
 * own button ("Sign in with ChatGPT"), and a sign-in that gives a code to enter on its page shows that code large, with
 * a Copy button and the page's link beside it. Where there is no such button (the web app run alone, a launcher from
 * before it, or an agent whose sign-in asks something in a terminal) it says the terminal command, as it always has.
 * Open Sourcebook never sees the login; it only asks how the sign-in is going, and calls `onSignedIn` when it is done.
 * A page that shows the command its own way passes it as `fallback`.
 *
 * `optional` is for an agent that is ready without signing in, where a sign-in only adds another account's models: its
 * ways are led by `optional.lead` and put in `optional.around`, and there is nothing at all, not even the terminal line,
 * when there are no ways to pick from or no button. How a sign-in ended before this was shown is not told again then.
 */
export function SignInStep({
  p,
  onSignedIn,
  fallback,
  optional,
  pollMs = POLL_MS,
}: {
  p: Provider;
  onSignedIn: () => void;
  fallback?: ReactNode;
  optional?: { lead: string; around: (body: ReactNode) => ReactNode };
  pollMs?: number;
}) {
  const client = useApi();
  const loaded = useLoad(() => client.agentSignIn(p.id), [client, p.id]);
  const [now, setNow] = useState<AgentSignInState>();
  const [problem, setProblem] = useState<unknown>();
  const state = now ?? loaded.data;
  const signedIn = useRef(onSignedIn);
  const told = useRef(false);
  // Whether a sign-in was started, or seen waiting, while this was shown: an optional one only tells of those.
  const [watched, setWatched] = useState(false);
  useEffect(() => {
    signedIn.current = onSignedIn;
  });

  // While the browser is waited for, ask how it is going until it ends.
  const waiting = state?.state === "waiting";
  if (waiting && !watched) setWatched(true);
  // An optional one says how a sign-in ended only for one it watched, so an old answer is not shown as new.
  const tell = state?.state === "done" && (!optional || watched);
  const failed = state?.state === "failed" && (!optional || watched);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      client.agentSignIn(p.id).then(setNow, (e: unknown) => setProblem(e));
    }, pollMs);
    return () => clearInterval(timer);
  }, [waiting, client, p.id, pollMs]);
  useEffect(() => {
    if (tell && !told.current) {
      told.current = true;
      signedIn.current();
    }
  }, [tell]);

  const terminal = fallback !== undefined ? (
    <>{fallback}</>
  ) : p.signIn ? (
    <>
      {t("signInStep.inTerminal")} <code>{p.signIn}</code>
    </>
  ) : (
    <>{t("signInStep.signInHere", { name: p.label })}</>
  );
  const none = isApiError(loaded.error) || state === undefined || state.state === "unsupported";
  const choices = state?.choices && state.choices.length > 1 ? state.choices : undefined;
  if (optional && (none || !choices)) return null;
  if (none) return terminal;

  async function start(choice?: string) {
    setProblem(undefined);
    told.current = false;
    setWatched(true);
    try {
      setNow(await client.startAgentSignIn(p.id, choice));
    } catch (e) {
      setProblem(e);
    }
  }

  const code = state.state === "waiting" ? state.code : undefined;
  const body = (
    <>
      {choices && !waiting ? (
        <span className="fr-signin-ways">
          <span className="fr-signin-lead">{failed ? t("signInStep.pickAgain") : (optional?.lead ?? t("signInStep.pick", { name: p.label }))}</span>
          <span className="fr-signin fr-signin-choices">
            {choices.map((c) => (
              <OutlineButton key={c.id} onClick={() => void start(c.id)}>
                {t("signInStep.signInWith", { label: c.label })}
              </OutlineButton>
            ))}
          </span>
        </span>
      ) : (
        <span className="fr-signin">
          <OutlineButton onClick={() => void start()} disabled={waiting}>
            {waiting ? t("signInStep.waiting") : state.state === "failed" ? t("signInStep.tryAgain") : t("signInStep.signIn")}
          </OutlineButton>
          <span>{waiting ? t(code ? "signInStep.finishWithCode" : "signInStep.finish") : t("signInStep.opens", { name: p.label })}</span>
        </span>
      )}
      {code && (
        <span className="fr-signin-code" role="group" aria-label={t("signInStep.codeLabel")}>
          <span className="fr-signin-lead">{t("signInStep.enterCode")}</span>
          <span className="fr-signin-code-row">
            <code className="fr-signin-code-box">{code}</code>
            <CopyButton text={code} label={t("signInStep.copyCode")} />
            {state.state === "waiting" && state.url && (
              <a className="fr-signin-page" href={state.url} target="_blank" rel="noreferrer">
                {t("signInStep.openPage")}
              </a>
            )}
          </span>
        </span>
      )}
      {state.state === "waiting" && state.url && !code && (
        <span className="fr-signin-more">
          {t("signInStep.didNotOpen")}{" "}
          <a href={state.url} target="_blank" rel="noreferrer">
            {t("signInStep.openPage")}
          </a>
        </span>
      )}
      {failed && state.state === "failed" && (
        <span className="fr-signin-more" role="alert">
          {state.message}
        </span>
      )}
      {tell && (
        <span className="fr-signin-more" role="status">
          {t("signInStep.signedIn")}
        </span>
      )}
      {problem !== undefined && (
        <span className="fr-signin-more" role="alert">
          {errorText(problem)}
        </span>
      )}
    </>
  );
  return optional ? <>{optional.around(body)}</> : body;
}
