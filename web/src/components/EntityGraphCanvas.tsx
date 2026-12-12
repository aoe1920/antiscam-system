"use client";

import React, { useEffect, useRef } from "react";
import cytoscape from "cytoscape";
import type { GraphEdgeItem, GraphNodeItem } from "@/lib/api";

interface Props {
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
}

/**
 * Khung trực quan hóa mạng lưới liên kết thực thể tối đa 3 bước bằng Cytoscape.js (FR-3.4, TC-34).
 */
export function EntityGraphCanvas({ nodes, edges }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current || nodes.length === 0) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements: [
        ...nodes.map((n) => ({
          data: {
            id: n.id,
            label: `${n.label}\n${n.value}`,
            violation: n.is_violation ? "yes" : "no",
          },
        })),
        ...edges.map((e, idx) => ({
          data: {
            id: `e_${idx}`,
            source: e.source,
            target: e.target,
            label: e.relationship,
          },
        })),
      ],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "text-wrap": "wrap",
            "font-size": "11px",
            "text-valign": "center",
            "text-halign": "right",
            "text-margin-x": 8,
            "background-color": "#8eeaff",
            color: "#eef8ff",
            width: 34,
            height: 34,
          },
        },
        {
          selector: 'node[violation = "yes"]',
          style: {
            "background-color": "#ff7b7b",
            "border-width": 3,
            "border-color": "rgba(255,255,255,.7)",
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": "rgba(238,248,255,.45)",
            "target-arrow-color": "rgba(238,248,255,.45)",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": "9px",
            color: "rgba(238,248,255,.74)",
            "text-rotation": "none",
            "text-margin-x": -36,
          },
        },
      ],
      layout: {
        name: "breadthfirst",
        directed: true,
        padding: 24,
        spacingFactor: 1.6,
      },
    });

    return () => {
      cy.destroy();
    };
  }, [nodes, edges]);

  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-xs text-[var(--ink3)]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#ff7b7b]" aria-hidden="true" />
          Đã bị tố cáo
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#8eeaff]" aria-hidden="true" />
          Thực thể liên quan
        </span>
      </div>
      {nodes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/25 px-4 py-6 text-center text-sm text-[var(--ink3)]">
          Chưa thấy liên kết nào với thực thể khác.
        </p>
      ) : (
        <div
          ref={containerRef}
          className="h-64 w-full rounded-2xl bg-white/5"
          role="img"
          aria-label={`Đồ thị liên kết: ${nodes.length} thực thể, ${edges.length} liên kết`}
        />
      )}
    </div>
  );
}
