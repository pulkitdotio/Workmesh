"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Task, Schema } from "@/frontend/api/types";
import { graphLayout } from "@/frontend/graph-layout";
import { label, useNow } from "@/frontend/hooks";
import { Badge, Button } from "./ui";

export default function WorkGraph({
  tasks,
  dependencies,
}: {
  tasks: Task[];
  dependencies: Schema<"Dependency">[];
}) {
  const pathname = usePathname();
  const [coarse, setCoarse] = useState(
    () => window.matchMedia("(pointer: coarse)").matches,
  );
  const [touchPan, setTouchPan] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(pointer: coarse)");
    const change = (event: MediaQueryListEvent) => setCoarse(event.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const now = useNow();
  const params = useSearchParams();
  const path = params.get("path")?.split(",").slice(0, 100) ?? [];
  const pathKey = path.join(",");
  const graph = useMemo(
    () => graphLayout(tasks, dependencies),
    [tasks, dependencies],
  );
  const nodes = graph.positions.map((node) => {
    const task = tasks.find((value) => value.id === node.id)!;
    const overdue =
      task.status !== "done" && !!task.dueAt && Date.parse(task.dueAt) < now;
    const query = new URLSearchParams(params);
    query.set("task", task.id);
    return {
      ...node,
      type: "default",
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className: `aw-graph-task ${pathKey.split(",").includes(task.id) ? "aw-graph-highlight" : ""}`,
      ariaLabel: `${task.title}, ${label(task.status)}${overdue ? ", overdue" : ""}`,
      data: {
        label: (
          <div>
            <Link href={`${pathname}?${query}`} scroll={false}>
              {task.title}
            </Link>
            <div className="aw-graph-meta">
              <Badge value={task.status} />
              {overdue && <span className="aw-date-overdue">Overdue</span>}
            </div>
          </div>
        ),
      },
      draggable: false,
      style: { width: 250 },
    };
  });
  const edges = graph.edges.map((edge) => {
    const highlighted = path.some(
      (id, index) =>
        id === edge.prerequisiteTaskId &&
        path[index + 1] === edge.dependentTaskId,
    );
    return {
      id: edge.id,
      source: edge.prerequisiteTaskId,
      target: edge.dependentTaskId,
      type: "smoothstep",
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 18,
        height: 18,
        color: highlighted ? "#e8c987" : "#737373",
      },
      style: {
        stroke: highlighted ? "#e8c987" : "#737373",
        strokeWidth: highlighted ? 3 : 1.5,
      },
      ariaLabel: `Prerequisite ${tasks.find((t) => t.id === edge.prerequisiteTaskId)?.title} before ${tasks.find((t) => t.id === edge.dependentTaskId)?.title}`,
      focusable: true,
    };
  });
  return (
    <>
      {coarse && (
        <div className="aw-graph-touch-tools">
          <p>Scroll the page normally. Enable panning to move the graph.</p>
          <Button
            variant="secondary"
            aria-pressed={touchPan}
            onClick={() => setTouchPan(!touchPan)}
          >
            {touchPan ? "Stop panning" : "Pan graph"}
          </Button>
        </div>
      )}
      <div
        className="aw-graph-canvas"
        data-touch-pan={coarse && !touchPan ? "false" : "true"}
        role="region"
        aria-label="Directed task dependency graph"
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.15}
          maxZoom={2}
          nodesDraggable={false}
          panOnDrag={!coarse || touchPan}
          nodesConnectable={false}
          edgesReconnectable={false}
          zoomOnScroll={false}
          panOnScroll={false}
          preventScrolling={false}
          colorMode="dark"
          proOptions={{ hideAttribution: false }}
        >
          <Background color="#303030" gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {graph.hiddenEdges > 0 && (
        <p className="aw-muted aw-list-note">
          {graph.hiddenEdges} loaded connections refer to tasks outside this
          loaded view. Load more tasks or use the linked dependency list.
        </p>
      )}
      {path.length > 0 && (
        <p className="aw-warning aw-info aw-list-note">
          The selected risk path is highlighted. Tasks outside the loaded graph
          remain available in the linked evidence list.
        </p>
      )}
      <p className="aw-muted aw-list-note">
        Arrows point from prerequisite to dependent. Drag the canvas to pan; use
        the zoom and fit controls. Tab to task links or use the list below.
      </p>
    </>
  );
}
