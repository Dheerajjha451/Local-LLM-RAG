'use client';
import { Background, Controls, MarkerType, Position, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
const steps = ['Upload', 'Extract', 'Chunk', 'Embed', 'Store', 'ACL', 'Retrieve', 'Rank', 'Answer'];
export default function ProcessFlow({
  stage,
  onSelect,
}: {
  stage: number;
  onSelect: (stage: number) => void;
}) {
  const nodes = steps.map((label, index) => ({
    id: String(index),
    position: {
      x: (Math.floor(index / 3) % 2 === 0 ? index % 3 : 2 - (index % 3)) * 180,
      y: Math.floor(index / 3) * 100,
    },
    sourcePosition:
      index % 3 === 2
        ? Position.Bottom
        : Math.floor(index / 3) % 2 === 0
          ? Position.Right
          : Position.Left,
    targetPosition:
      index > 0 && index % 3 === 0
        ? Position.Top
        : Math.floor(index / 3) % 2 === 0
          ? Position.Left
          : Position.Right,
    className: `process-node ${index === stage ? 'active' : index < stage ? 'complete' : ''}`,
    data: {
      label: (
        <>
          <small>{String(index + 1).padStart(2, '0')}</small>
          <strong>{label}</strong>
          <span>{index === stage ? 'Current step' : index < stage ? 'Completed' : 'Waiting'}</span>
        </>
      ),
    },
  }));
  const edges = steps.slice(1).map((_, i) => ({
    id: String(i),
    source: String(i),
    target: String(i + 1),
    animated: i + 1 === stage,
    markerEnd: { type: MarkerType.ArrowClosed },
    style: { stroke: i < stage ? '#45b69a' : '#71847c', strokeWidth: 2 },
  }));
  return (
    <div className="process-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        minZoom={0.25}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => {
          const index = Number(node.id);
          if (index <= stage) onSelect(index);
        }}
      >
        <Background gap={25} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
