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
            "text-valign": "bottom",
            "text-margin-y": 6,
            "background-color": "#0f172a",
            color: "#0f172a",
            width: 34,
            height: 34,
          },
        },
        {
          selector: 'node[violation = "yes"]',
          style: {
            "background-color": "#b91c1c",
            "border-width": 3,
            "border-color": "#fecaca",
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": "#94a3b8",
            "target-arrow-color": "#94a3b8",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": "9px",
            color: "#475569",
          },
        },
      ],
      layout: {
        name: "breadthfirst",
        directed: true,
        padding: 24,
      },
    });

    return () => {
      cy.destroy();
    };
  }, [nodes, edges]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">
          Đồ thị liên kết thực thể Neo4j (tối đa 3 bước)
        </h3>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-700" />
            Nút vi phạm
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-900" />
            Thực thể tra cứu
          </span>
        </div>
      </div>
      {nodes.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded border border-dashed border-slate-200 text-sm text-slate-500">
          Nhập số điện thoại, số tài khoản hoặc bài đăng để vẽ cây liên kết thực thể.
        </div>
      ) : (
        <div ref={containerRef} className="h-72 w-full rounded bg-slate-50" />
      )}
    </div>
  );
}
