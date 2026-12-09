"use client";

import React from "react";

interface DiffViewerProps {
  unifiedDiff: string;
}

/** Renders a syntax-highlighted unified diff with accessible line numbers. */
export function DiffViewer({ unifiedDiff }: DiffViewerProps) {
  const lines = unifiedDiff.replace(/\r\n/g, "\n").split("\n");

  return (
    <div
      role="region"
      aria-label="Unified diff viewer"
      className="inset-surface rounded-lg overflow-hidden font-mono text-xs leading-relaxed"
    >
      <div className="max-h-[340px] overflow-auto p-3 space-y-0.5">
        {lines.map((line, idx) => {
          const isAdd = line.startsWith("+") && !line.startsWith("+++");
          const isDel = line.startsWith("-") && !line.startsWith("---");
          const isHunk = line.startsWith("@@") || line.startsWith("---") || line.startsWith("+++");

          const rowClass = isAdd
            ? "bg-emerald-500/12 text-emerald-300 border-l-2 border-emerald-400"
            : isDel
              ? "bg-red-500/12 text-red-300 border-l-2 border-red-400"
              : isHunk
                ? "text-cyan-400 bg-cyan-500/5"
                : "text-zinc-300";

          return (
            <div key={idx} className={`px-2 py-0.5 whitespace-pre ${rowClass}`}>
              <span className="inline-block w-8 select-none text-zinc-400 text-[10px]">
                {idx + 1}
              </span>
              {line}
            </div>
          );
        })}
      </div>
    </div>
  );
}
