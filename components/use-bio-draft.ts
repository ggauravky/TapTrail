"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { answer } from "@/lib/answer";
import { publishPage, saveDraft, type DraftReply } from "@/lib/bio/actions";
import type { Design } from "@/lib/bio/design";
import type { EditorPage } from "@/lib/bio/queries";

/** Saved after a pause of this length. */
const PAUSE_MS = 900;
/** Waits between tries while there is no answer. */
const RETRY_MS = [3000, 6000, 15_000, 30_000];
const STEPS_MAX = 100;

type History = { past: Design[]; now: Design; future: Design[]; /** What the last step changed. */ group: string | null };
type Step = { type: "change"; to: (now: Design) => Design; group?: string } | { type: "undo" } | { type: "redo" } | { type: "pause" };

/** Typing in one field is one step to undo, not one for each letter. */
export function step(state: History, action: Step): History {
  const { past, now, future, group } = state;
  if (action.type === "pause") return group === null ? state : { ...state, group: null };
  if (action.type === "undo") return past.length ? { past: past.slice(0, -1), now: past.at(-1)!, future: [now, ...future], group: null } : state;
  if (action.type === "redo") return future.length ? { past: [...past, now], now: future[0], future: future.slice(1), group: null } : state;
  const next = action.to(now);
  if (next === now) return state;
  const joins = action.group !== undefined && action.group === group;
  return { past: joins ? past : [...past, now].slice(-STEPS_MAX), now: next, future: [], group: action.group ?? null };
}

export type Saving = "saved" | "saving" | "waiting" | "failed";

/** The design with its history, saved by itself. A newer draft from elsewhere is never overwritten in silence. */
export function useBioDraft(page: EditorPage) {
  const [history, dispatch] = useReducer(step, { past: [], now: page.design, future: [], group: null });
  const design = history.now;
  const text = JSON.stringify(design);
  const [saving, setSaving] = useState<Saving>("saved");
  const [problem, setProblem] = useState<string | null>(null);
  const [newer, setNewer] = useState<DraftReply["newer"] | null>(null);
  /** What visitors see, or null when that is something else than any draft of this tab. */
  const [live, setLive] = useState<string | null>(page.changed ? null : text);

  const saved = useRef({ text, version: page.version });
  const latest = useRef(design);
  const work = useRef<Promise<unknown> | null>(null);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tries = useRef(0);
  const again = useRef<() => void>(() => {});

  const save = useCallback(() => {
    clearTimeout(timer.current);
    const sent = latest.current;
    const body = JSON.stringify(sent);
    if (work.current || stopped.current || body === saved.current.text) return;
    setSaving("saving");
    work.current = (async () => {
      const reply: DraftReply = await answer(saveDraft(saved.current.version, sent));
      work.current = null;
      if (reply.ok && reply.version) {
        saved.current = { text: body, version: reply.version };
        tries.current = 0;
        setProblem(null);
        if (JSON.stringify(latest.current) === body) setSaving("saved");
        else again.current();
      } else if (reply.newer) {
        stopped.current = true;
        setNewer(reply.newer);
        setSaving("failed");
      } else {
        setProblem(reply.message ?? null);
        setSaving("failed");
        timer.current = setTimeout(() => again.current(), RETRY_MS[Math.min(tries.current++, RETRY_MS.length - 1)]);
      }
    })();
  }, []);

  useEffect(() => {
    again.current = save;
  }, [save]);

  useEffect(() => {
    latest.current = design;
    if (text === saved.current.text || stopped.current) {
      if (!stopped.current && !work.current) setSaving("saved");
      return;
    }
    setSaving((now) => (now === "failed" ? now : "waiting"));
    clearTimeout(timer.current);
    timer.current = setTimeout(save, PAUSE_MS);
  }, [design, text, save]);

  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && save();
    window.addEventListener("online", save);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("online", save);
      document.removeEventListener("visibilitychange", hidden);
      // Going to another page of the dashboard: the last words are still sent.
      save();
      clearTimeout(timer.current);
    };
  }, [save]);

  // Closing the tab asks first while something is not saved.
  useEffect(() => {
    if (saving === "saved") return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [saving]);

  const change = useCallback((to: (now: Design) => Design, group?: string) => dispatch({ type: "change", to, group }), []);

  const publish = async (): Promise<DraftReply> => {
    clearTimeout(timer.current);
    await work.current;
    if (stopped.current) return { ok: false, message: "Choose first which version to keep." };
    const sent = latest.current;
    const body = JSON.stringify(sent);
    const run = answer(publishPage(saved.current.version, sent));
    work.current = run;
    const reply: DraftReply = await run;
    work.current = null;
    if (reply.ok && reply.version) {
      saved.current = { text: body, version: reply.version };
      setLive(body);
      setProblem(null);
      if (JSON.stringify(latest.current) === body) setSaving("saved");
      else save();
    } else if (reply.newer) {
      stopped.current = true;
      setNewer(reply.newer);
      setSaving("failed");
    }
    return reply;
  };

  /** Ends the question which version to keep. Theirs becomes one step here, so it can be undone. */
  const settle = (keep: "mine" | "theirs") => {
    if (!newer) return;
    stopped.current = false;
    saved.current = { text: JSON.stringify(newer.design), version: newer.version };
    setNewer(null);
    if (keep === "theirs") change(() => newer.design);
    else save();
  };

  return {
    design,
    text,
    change,
    /** The next change is a new step, also in the same field. */
    pause: useCallback(() => dispatch({ type: "pause" }), []),
    undo: history.past.length > 0 ? () => dispatch({ type: "undo" }) : null,
    redo: history.future.length > 0 ? () => dispatch({ type: "redo" }) : null,
    saving,
    problem,
    newer,
    settle,
    publish,
    /** Visitors see exactly this. */
    isLive: live === text,
    save,
  };
}
