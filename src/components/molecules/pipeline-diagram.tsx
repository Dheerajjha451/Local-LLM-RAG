'use client';

import { Background, Controls, MarkerType, Position, ReactFlow } from '@xyflow/react';
import { stages } from '@/constants/simulation';
import '@xyflow/react/dist/style.css';

type Props = { stage: number; unlocked: number; onSelect: (stage: number) => void };

export default function PipelineDiagram({ stage, unlocked, onSelect }: Props) {
  const nodes = stages.map(({ title, icon: Icon }, index) => ({
    id: String(index),
    position: { x: (index % 3) * 260, y: Math.floor(index / 3) * 170 },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    selectable: index <= unlocked,
    className: index === stage ? 'pipeline-node active' : 'pipeline-node',
    style: { opacity: index <= unlocked ? 1 : 0.5, width: 190 },
    data: {
      label: (
        <>
          <Icon size={23} />
          <strong>
            {index + 1}. {title}
          </strong>
          <small>
            {index === stage
              ? 'Inspecting this stage'
              : index <= unlocked
                ? 'Available to inspect'
                : 'Advance to unlock'}
          </small>
        </>
      ),
    },
  }));
  const edges = stages.slice(1).map((_, index) => ({
    id: `edge-${index}`,
    source: String(index),
    target: String(index + 1),
    type: 'smoothstep',
    animated: index + 1 === stage,
    markerEnd: { type: MarkerType.ArrowClosed },
    style: { stroke: index < unlocked ? '#187c78' : '#aab9b6', strokeWidth: 2 },
  }));
  return (
    <div className="pipeline-canvas" aria-label="Connected RAG pipeline diagram">
      <ReactFlow
        proOptions={{ hideAttribution: true }}
        nodes={nodes}
        edges={edges}
        fitView
        minZoom={0.35}
        maxZoom={1.5}
        nodesDraggable={false}
        nodesConnectable={false}
        deleteKeyCode={null}
        onNodeClick={(_, node) => {
          const index = Number(node.id);
          if (index <= unlocked) onSelect(index);
        }}
      >
        <Background gap={22} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
