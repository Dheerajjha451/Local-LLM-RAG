'use client';

import type { LabDocument } from '@/types/simulation';
import { useEffect } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type Edge,
} from '@xyflow/react';
import { documentChunks } from '@/lib/simulation/search';
import '@xyflow/react/dist/style.css';

type Props = {
  documents: LabDocument[];
  matches: string[];
  queried: boolean;
  viewer: string;
  onInspect: (id: string) => void;
};
function Canvas({ documents, matches, queried, viewer, onInspect }: Props) {
  const { fitView } = useReactFlow();
  const signature = documents.map((doc) => `${doc.id}-${doc.phase}`).join(',');
  useEffect(() => {
    const timer = setTimeout(() => {
      void fitView({ padding: 0.2, duration: 0 });
    }, 80);
    return () => clearTimeout(timer);
  }, [signature, queried, fitView]);
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  let row = 0;
  function edge(source: string, target: string, active = false) {
    edges.push({
      id: `${source}:${target}`,
      source,
      target,
      animated: active,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { stroke: active ? '#087f70' : '#b5c8c0', strokeWidth: active ? 3 : 1.5 },
    });
  }
  for (const doc of documents) {
    const chunks = doc.phase > 0 ? documentChunks(doc) : [];
    const allowed = viewer === 'owner' || doc.shared;
    nodes.push({
      id: doc.id,
      position: { x: 0, y: row * 100 },
      sourcePosition: Position.Right,
      className: 'lab-node lab-document',
      data: {
        label: (
          <>
            <strong>{doc.name}</strong>
            <small>
              {doc.phase === 0
                ? 'Inserted · awaiting chunking'
                : doc.phase === 1
                  ? 'Chunked · awaiting index'
                  : 'Indexed'}{' '}
              · {doc.shared ? 'Shared' : 'Private'}
            </small>
          </>
        ),
      },
    });
    chunks.forEach((chunk, i) => {
      const hit = matches.includes(chunk.id);
      nodes.push({
        id: chunk.id,
        position: { x: 270, y: (row + i) * 100 },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        className: `lab-node lab-chunk ${hit ? 'matched' : ''}`,
        data: {
          label: (
            <>
              <strong>
                Chunk {i + 1} {hit ? '· match' : ''}
              </strong>
              <small>{chunk.content.slice(0, 65)}…</small>
            </>
          ),
        },
      });
      edge(doc.id, chunk.id, doc.phase === 1);
      if (doc.phase === 2) edge(chunk.id, 'index', hit);
    });
    row += Math.max(1, chunks.length) + 1;
    if (!allowed) nodes[nodes.length - chunks.length - 1].style = { opacity: 0.45 };
  }
  if (documents.some((doc) => doc.phase === 2))
    nodes.push({
      id: 'index',
      position: { x: 550, y: Math.max(0, row * 40 - 60) },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className: 'lab-node lab-index',
      data: {
        label: (
          <>
            <strong>Search index</strong>
            <small>
              MiniSearch · local lexical index
              <br />
              Permission filter: {viewer}
            </small>
          </>
        ),
      },
    });
  if (queried) {
    nodes.push({
      id: 'result',
      position: { x: 820, y: Math.max(0, row * 40 - 60) },
      targetPosition: Position.Left,
      className: 'lab-node matched',
      data: {
        label: (
          <>
            <strong>{matches.length} retrieved passages</strong>
            <small>Inspect the evidence below</small>
          </>
        ),
      },
    });
    if (documents.some((doc) => doc.phase === 2)) edge('index', 'result', matches.length > 0);
  }
  return (
    <ReactFlow
      proOptions={{ hideAttribution: true }}
      nodes={nodes}
      edges={edges}
      fitView
      minZoom={0.1}
      maxZoom={1.8}
      nodesDraggable={false}
      nodesConnectable={false}
      deleteKeyCode={null}
      onNodeClick={(_, node) => onInspect(node.id)}
    >
      <Background gap={24} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
export default function RetrievalCanvas(props: Props) {
  return (
    <div className="lab-canvas" aria-label="Live document and chunk graph">
      <ReactFlowProvider>
        <Canvas {...props} />
      </ReactFlowProvider>
    </div>
  );
}
