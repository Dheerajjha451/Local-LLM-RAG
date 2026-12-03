'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { SimulationInspector } from '@/components/molecules/simulation-inspector';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import { chunkText } from '@/lib/rag/chunk';

import { RetrievalLab } from '@/components/organisms/retrieval-lab';
import { examples, stages } from '@/constants/simulation';

const PipelineDiagram = dynamic(() => import('@/components/molecules/pipeline-diagram'), {
  ssr: false,
  loading: () => (
    <div className="pipeline-canvas pipeline-loading">Loading interactive diagram…</div>
  ),
});

export function RagSandbox() {
  const [selected, setSelected] = useState<number | null>(null);
  const [stage, setStage] = useState(0);
  const [unlocked, setUnlocked] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dropError, setDropError] = useState('');
  useEffect(() => {
    if (!playing) return;
    if (stage === stages.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStage(stage + 1);
      setUnlocked((value) => Math.max(value, stage + 1));
    }, 2400);
    return () => clearTimeout(timer);
  }, [playing, stage]);
  function goTo(index: number) {
    setPlaying(false);
    setStage(index);
  }
  const sample = selected === null ? null : examples[selected];
  const chunks = sample ? chunkText(sample.text) : [];
  function select(index: number) {
    if (index >= 0 && index < examples.length) {
      setPlaying(false);
      setUnlocked(0);
      setDropError('');
      setSelected(index);
      setStage(0);
    }
  }
  return (
    <main className="sandbox">
      <header>
        <Link href="/">← Back to home</Link>
        <Link href="/app">Open workspace</Link>
      </header>
      <div className="sandbox-intro">
        <span>INTERACTIVE WALKTHROUGH</span>
        <h1>Follow a document through RAG.</h1>
        <p>
          Drag a sample into the upload area, then step through the pipeline. This is a browser-only
          illustration; no model or database is called.
        </p>
      </div>
      <RetrievalLab />
      <h2 className="walkthrough-heading">Guided walkthrough</h2>
      <div className="simulation-toolbar">
        <span>
          {sample ? `Selected: ${sample.name}` : 'Start by selecting a sample document below.'}
        </span>
        <button
          disabled={!sample || stage === stages.length - 1}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? 'Pause walkthrough' : 'Play walkthrough'}
        </button>
        <button
          onClick={() => {
            setPlaying(false);
            setStage(0);
            setUnlocked(0);
            setSelected(null);
            setDropError('');
          }}
        >
          Reset
        </button>
      </div>
      <PipelineDiagram stage={stage} unlocked={unlocked} onSelect={goTo} />
      <div className="flow-board" aria-label="Pipeline steps">
        {stages.map(({ title, icon: Icon }, i) => (
          <button
            key={title}
            className={i === stage ? 'flow-node current' : 'flow-node'}
            disabled={i > unlocked}
            onClick={() => goTo(i)}
            aria-current={i === stage ? 'step' : undefined}
          >
            <Icon size={20} />
            <strong>{title}</strong>
            <small>
              {i === stage ? 'Current step' : i < stage ? 'Previous step' : 'Upcoming step'}
            </small>
          </button>
        ))}
      </div>
      <div className="sandbox-layout">
        <section className="sandbox-card">
          <div className="sandbox-progress">
            STEP {stage + 1} OF {stages.length}
          </div>
          <h2>{stages[stage].title}</h2>
          <p>{stages[stage].detail}</p>
          {stage === 0 && (
            <div className="demo-picker">
              <div
                className="dropzone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const value = e.dataTransfer.getData('text/plain');
                  if (/^\d+$/.test(value) && Number(value) < examples.length) select(Number(value));
                  else
                    setDropError(
                      'Choose one of the sample cards. To upload your own files, open the workspace.',
                    );
                }}
              >
                <FileText size={28} />
                <strong>{sample ? sample.name : 'Drop a sample here'}</strong>
                <span>
                  {sample
                    ? 'Ready to process. Select Next step.'
                    : 'Drag a document from the right, or select one.'}
                </span>
              </div>
              <div className="demo-files" aria-label="Sample documents">
                {examples.map((doc, i) => (
                  <button
                    key={doc.name}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))}
                    onClick={() => select(i)}
                    aria-pressed={selected === i}
                  >
                    <FileText size={20} />
                    <span>
                      <b>{doc.name}</b>
                      <small>{doc.kind} · sample</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {dropError && <p role="alert">{dropError}</p>}
          {stage === 1 && <pre>{sample?.text || 'Select a sample at the upload step.'}</pre>}
          {stage === 2 && (
            <div className="sandbox-chunks">
              {sample ? (
                <>
                  <p>
                    {chunks.length} passage{chunks.length === 1 ? '' : 's'} created from{' '}
                    {sample.name}.
                  </p>
                  {chunks.map((chunk, i) => (
                    <article key={i}>
                      <b>Chunk {i + 1}</b>
                      <p>{chunk}</p>
                    </article>
                  ))}
                </>
              ) : (
                <p>Select a sample first.</p>
              )}
            </div>
          )}
          {stage >= 3 && sample && (
            <SimulationInspector
              key={selected}
              stage={stage}
              name={sample.name}
              chunks={chunks}
              documentId={`sample-${selected! + 1}`}
            />
          )}
          <p className="simulation-status" role="status">
            {playing
              ? `Playing: ${stages[stage].title}. Pause to inspect the data.`
              : !sample
                ? 'Choose or drag a sample to begin.'
                : stage === stages.length - 1
                  ? 'Walkthrough complete. Search the sample above or open the workspace to try real inference.'
                  : `Next: ${stages[stage + 1].title}. Select Next step or Play walkthrough.`}
          </p>
          <div className="sandbox-controls">
            <button disabled={stage === 0} onClick={() => goTo(stage - 1)}>
              Previous
            </button>
            <span>
              {!sample
                ? 'Select a sample to continue.'
                : 'Select Next step to follow the document.'}
            </span>
            <button
              disabled={stage === stages.length - 1 || !sample}
              onClick={() => {
                goTo(stage + 1);
                setUnlocked((value) => Math.max(value, stage + 1));
              }}
            >
              Next step
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
