"use client";

import React, { useMemo } from "react";
import type { CodebaseGraph, GraphNode } from "@/types/codepulse";

interface DependencyGraphProps {
  graph: CodebaseGraph;
  selectedNodeId: string | null;
  blastRadiusIds: string[];
  onSelectNode: (nodeId: string) => void;
}

interface PositionedNode extends GraphNode {
  x: number;
  y: number;
}

export function DependencyGraph({
  graph,
  selectedNodeId,
  blastRadiusIds,
  onSelectNode,
}: DependencyGraphProps) {
  const width = 760;
  const height = 400;

  const positioned = useMemo<PositionedNode[]>(() => {
    const nodes = graph.nodes;
    if (nodes.length === 0) return [];

    // Topological-style column layering based on outDegree - inDegree
    const sorted = [...nodes].sort((a, b) => b.outDegree - a.outDegree || a.inDegree - b.inDegree);
    const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(sorted.length))));
    const rowsPerCol = Math.ceil(sorted.length / cols);

    return sorted.map((node, idx) => {
      const col = Math.floor(idx / rowsPerCol);
      const row = idx % rowsPerCol;
      const colSpacing = width / (cols + 1);
      const rowSpacing = height / (rowsPerCol + 1);

      // Deterministic subtle stagger so parallel edges stay readable
      const staggerX = (row % 2 === 0 ? -1 : 1) * 18;
      return {
        ...node,
        x: Math.round((col + 1) * colSpacing + staggerX),
        y: Math.round((row + 1) * rowSpacing),
      };
    });
  }, [graph.nodes]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, PositionedNode>();
    for (const n of positioned) m.set(n.id, n);
    return m;
  }, [positioned]);

  const blastSet = useMemo(() => new Set(blastRadiusIds), [blastRadiusIds]);

  if (positioned.length === 0) {
    return (
      <div className="h-[360px] flex items-center justify-center text-xs font-mono text-zinc-400">
        No source modules loaded.
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-lg inset-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.07] bg-white/[0.02] text-[11px] font-mono text-zinc-400">
        <span>AST IMPORT TOPOLOGY ({graph.nodes.length} NODES / {graph.edges.length} EDGES)</span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400" /> Target
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-orange-500" /> Blast Radius
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" /> High Risk / Cycle
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[340px] sm:h-[380px] select-none"
        role="img"
        aria-label="Interactive codebase dependency graph"
      >
        <defs>
          <marker
            id="arrow-default"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(148, 163, 184, 0.5)" />
          </marker>
          <marker
            id="arrow-blast"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#F97316" />
          </marker>
          <marker
            id="arrow-cycle"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#EF4444" />
          </marker>
        </defs>

        {/* Edges */}
        {graph.edges.map((edge, idx) => {
          const src = nodeMap.get(edge.source);
          const dst = nodeMap.get(edge.target);
          if (!src || !dst) return null;

          const isBlastEdge =
            (selectedNodeId && edge.target === selectedNodeId && blastSet.has(edge.source)) ||
            (blastSet.has(edge.source) && blastSet.has(edge.target));

          const midX = (src.x + dst.x) / 2;
          const midY = (src.y + dst.y) / 2 - 22;

          const stroke = edge.isCircular
            ? "#EF4444"
            : isBlastEdge
              ? "#F97316"
              : "rgba(148, 163, 184, 0.28)";

          const marker = edge.isCircular
            ? "url(#arrow-cycle)"
            : isBlastEdge
              ? "url(#arrow-blast)"
              : "url(#arrow-default)";

          return (
            <path
              key={`${edge.source}->${edge.target}-${idx}`}
              d={`M ${src.x} ${src.y} Q ${midX} ${midY} ${dst.x} ${dst.y}`}
              fill="none"
              stroke={stroke}
              strokeWidth={edge.isCircular || isBlastEdge ? 2 : 1.2}
              strokeDasharray={edge.isCircular ? "5 4" : undefined}
              markerEnd={marker}
              className="transition-all duration-200"
            />
          );
        })}

        {/* Nodes */}
        {positioned.map((node) => {
          const isSelected = node.id === selectedNodeId;
          const isBlast = blastSet.has(node.id);
          const isHighRisk = node.riskScore >= 45 || node.findingsCount > 0;

          const ringColor = isSelected
            ? "#22D3EE"
            : isBlast
              ? "#F97316"
              : isHighRisk
                ? "#EF4444"
                : "rgba(255,255,255,0.22)";

          const fillColor = isSelected
            ? "rgba(34, 211, 238, 0.16)"
            : isBlast
              ? "rgba(249, 115, 22, 0.16)"
              : "#121720";

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${node.id}, risk score ${node.riskScore}, ${node.findingsCount} findings`}
              onClick={() => onSelectNode(node.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectNode(node.id);
                }
              }}
              className="cursor-pointer group focus-visible:outline-none"
            >
              <circle
                r={isSelected ? 28 : 24}
                fill="none"
                stroke="#22D3EE"
                strokeWidth={1.5}
                className="opacity-0 group-focus-visible:opacity-100 transition-opacity"
              />
              <circle
                r={isSelected ? 24 : 20}
                fill={fillColor}
                stroke={ringColor}
                strokeWidth={isSelected ? 2.5 : 1.5}
                className="transition-all duration-150"
              />
              <text
                textAnchor="middle"
                dy="4"
                className="fill-zinc-100 font-mono text-[10px] font-semibold pointer-events-none"
              >
                {node.riskScore}
              </text>
              <rect
                x={-68}
                y={26}
                width={136}
                height={18}
                rx={4}
                fill="rgba(7, 9, 13, 0.9)"
                stroke="rgba(255,255,255,0.08)"
              />
              <text
                textAnchor="middle"
                y={38}
                className="fill-zinc-300 font-mono text-[10px] pointer-events-none"
              >
                {node.label.length > 20 ? `${node.label.slice(0, 18)}..` : node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
