"use client";

import React from "react";
import { GitPullRequest } from "lucide-react";
import type { PRReviewResult } from "@/types/codepulse";

interface PrReviewPanelProps {
  diffInput: string;
  prReview: PRReviewResult | null;
  isReviewingPr: boolean;
  onDiffChange: (val: string) => void;
  onRunReview: () => void;
}

/** M4 PR Diff Reviewer panel for auditing unified git diffs against security and quality rules. */
export function PrReviewPanel({
  diffInput,
  prReview,
  isReviewingPr,
  onDiffChange,
  onRunReview,
}: PrReviewPanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-6 panel-surface rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitPullRequest className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">Unified Git Diff Input</h2>
          </div>
          <button
            type="button"
            onClick={onRunReview}
            disabled={isReviewingPr}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-orange-500 hover:bg-orange-400 text-black active:scale-[0.97] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
          >
            {isReviewingPr ? "Auditing Diff..." : "Audit PR Diff"}
          </button>
        </div>
        <textarea
          value={diffInput}
          onChange={(e) => onDiffChange(e.target.value)}
          rows={18}
          aria-label="Unified git diff input"
          className="w-full p-3 rounded-lg inset-surface font-mono text-xs text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 leading-relaxed"
        />
      </div>

      <div className="lg:col-span-6 panel-surface rounded-xl p-4 space-y-4">
        <h2 className="text-sm font-semibold text-white">Automated PR Verdict &amp; Audit</h2>
        {!prReview ? (
          <div className="inset-surface rounded-lg p-6 text-center space-y-3">
            <p className="text-xs font-mono text-zinc-300">
              Paste any unified `git diff` on the left (preloaded with a sample vulnerable PR) and click{" "}
              <span className="text-orange-400">Audit PR Diff</span> to run security, type-safety, and architecture checks.
            </p>
            <button
              type="button"
              onClick={onRunReview}
              className="px-3 py-1.5 rounded-md text-xs font-mono bg-white/10 hover:bg-white/15 text-white border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              Run Audit Now
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="inset-surface rounded-lg p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-400">Verdict</div>
                <div
                  className={`text-base font-bold font-mono uppercase ${
                    prReview.verdict === "approve"
                      ? "text-emerald-400"
                      : prReview.verdict === "request-changes"
                        ? "text-red-400"
                        : "text-orange-400"
                  }`}
                >
                  {prReview.verdict}
                </div>
                <div className="text-xs text-zinc-300 mt-1">{prReview.summary}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-mono text-zinc-400">QUALITY SCORE</div>
                <div className="text-2xl font-bold font-mono text-cyan-400">
                  {prReview.overallScore}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {prReview.findings.map((f) => (
                <div
                  key={f.id}
                  className="inset-surface rounded-lg p-3 border-l-2 border-l-red-400 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-red-300 font-semibold">
                      [{f.severity.toUpperCase()}] {f.title}
                    </span>
                    <span className="text-zinc-400">
                      {f.file}:{f.line}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{f.explanation}</p>
                  <p className="text-[11px] font-mono text-emerald-300">
                    Suggestion: {f.suggestion}
                  </p>
                </div>
              ))}
            </div>

            <div className="inset-surface rounded-lg p-3 space-y-1.5">
              <div className="text-[11px] font-mono uppercase text-zinc-300">
                Recommended Verification Tests
              </div>
              {prReview.suggestedTests.map((t, idx) => (
                <div key={idx} className="text-xs font-mono text-cyan-300">
                  • {t}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
