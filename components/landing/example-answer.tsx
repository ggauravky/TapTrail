"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Plays an answer that is already on the page. Nothing is sent. */
export function ExampleAnswer({ text }: { text: string }) {
  /** 0 before the first press, when everything stands there. */
  const [turn, setTurn] = useState(0);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), 450);
    return () => clearTimeout(timer);
  }, [waiting]);

  return (
    <div className="min-w-0 lg:pt-17">
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 border-b py-1.5 pr-1.5 pl-4 sm:pl-5">
          <p className="font-medium">
            Example answer{" "}
            <span role="status" className="ml-2 font-mono text-sm text-trail">
              {waiting ? "…" : "201 Created"}
            </span>
          </p>
          <Button
            variant="secondary"
            className="h-11 bg-accent px-5 sm:h-11 [@media(scripting:none)]:hidden"
            onClick={() => {
              setWaiting(true);
              setTurn(turn + 1);
            }}
          >
            Send
          </Button>
        </div>
        <pre className="px-4 py-4 font-mono text-[0.9375rem] leading-relaxed whitespace-pre-wrap wrap-anywhere sm:px-5 sm:py-5">
          <code>
            {text.split("\n").map((line, index) => (
              <span
                key={`${turn}-${index}`}
                className={turn > 0 ? "block animate-rise" : "block"}
                style={{ visibility: waiting ? "hidden" : undefined, animationDelay: turn > 0 ? `${600 + index * 35}ms` : undefined }}
              >
                {line}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
