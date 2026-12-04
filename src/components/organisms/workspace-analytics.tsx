'use client';
import { useQuery } from '@tanstack/react-query';
import { TOPIC_LABELS, type QuestionTopic } from '@/lib/rag/topic';

type Analytics = {
  langsmithConfigured: boolean;
  questions: {
    topic: QuestionTopic;
    outcome: 'retrieved' | 'no_evidence' | 'conversational';
    total: number;
  }[];
  documents: { topic: QuestionTopic; total: number }[];
};

export function WorkspaceAnalytics({ workspaceId }: { workspaceId: string }) {
  const analytics = useQuery<Analytics>({
    queryKey: ['workspace-analytics', workspaceId],
    queryFn: async () => {
      const response = await fetch(
        `/api/workspaces/analytics?workspaceId=${encodeURIComponent(workspaceId)}`,
      );
      if (!response.ok) throw new Error('Could not load analytics.');
      return response.json();
    },
  });
  if (analytics.isLoading)
    return (
      <section className="panel setting-card taxonomy-analytics analytics-loading" aria-busy="true">
        <h2>Topics and retrieval</h2>
        <div role="status" aria-label="Loading analytics" className="analytics-skeleton">
          <span className="admin-skeleton-line" />
          <span className="admin-skeleton-line short" />
          {Array.from({ length: 6 }, (_, index) => (
            <div className="analytics-skeleton-row" key={index}>
              <span className="admin-skeleton-line" />
              <span className="admin-skeleton-line" />
              <span className="admin-skeleton-line" />
            </div>
          ))}
        </div>
      </section>
    );
  if (analytics.isError)
    return (
      <section className="panel setting-card taxonomy-analytics" role="alert">
        Could not load analytics. Apply the latest database migration and retry.{' '}
        <button className="text-link" onClick={() => analytics.refetch()}>
          Retry
        </button>
      </section>
    );
  const counts = Object.keys(TOPIC_LABELS).map((key) => {
    const topic = key as QuestionTopic;
    const rows = analytics.data?.questions.filter((row) => row.topic === topic) || [];
    return {
      topic,
      questions: rows.reduce((n, row) => n + Number(row.total), 0),
      noEvidence: rows
        .filter((row) => row.outcome === 'no_evidence')
        .reduce((n, row) => n + Number(row.total), 0),
      documents: Number(analytics.data?.documents.find((row) => row.topic === topic)?.total || 0),
    };
  });
  const max = Math.max(1, ...counts.map((count) => count.questions));
  return (
    <section className="panel setting-card taxonomy-analytics">
      <h2>Topics and retrieval</h2>
      <p>
        LangSmith:{' '}
        {analytics.data?.langsmithConfigured
          ? 'Configured (delivery not verified).'
          : 'Not configured.'}{' '}
        <a href="https://smith.langchain.com/" target="_blank" rel="noopener noreferrer">
          Open LangSmith
        </a>
      </p>
      <p>
        Question categories for the last 30 days. Document counts include only documents you can
        access. Labels are approximate; questions and answers are not stored here.
      </p>
      <div className="topic-chart">
        {counts.map(({ topic, questions, noEvidence, documents }) => (
          <div className="topic-row" key={topic}>
            <span>{TOPIC_LABELS[topic]}</span>
            <div className="topic-bar" aria-hidden="true">
              <i style={{ width: `${(questions / max) * 100}%` }} />
            </div>
            <span>
              {questions} questions · {noEvidence} without evidence · {documents} documents
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
