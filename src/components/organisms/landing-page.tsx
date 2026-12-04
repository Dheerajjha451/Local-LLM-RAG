import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowRight,
  Check,
  Database,
  FileText,
  GitBranch,
  Github,
  Layers3,
  LockKeyhole,
  Search,
  Sparkles,
} from 'lucide-react';
import { LandingMotion } from '@/components/atoms/landing-motion';

const process = [
  {
    number: '01',
    title: 'Bring your files',
    detail: 'Upload documents to a workspace you control.',
    icon: FileText,
  },
  {
    number: '02',
    title: 'Find the signal',
    detail: 'Text is chunked, embedded, and made searchable.',
    icon: Layers3,
  },
  {
    number: '03',
    title: 'Ask naturally',
    detail: 'Hybrid retrieval finds passages relevant to your question.',
    icon: Search,
  },
  {
    number: '04',
    title: 'See the source',
    detail: 'Explore the passages behind each response.',
    icon: Sparkles,
  },
];

/** An illustrative product diagram: model details rather than fabricated account activity. */
function PaperWorkspace() {
  return (
    <div className="paper-board" aria-label="Illustration of the Context retrieval workflow">
      <article className="paper-widget widget-source">
        <div className="widget-label">Source files</div>
        <div className="widget-source-icon">
          <FileText size={29} strokeWidth={1.35} />
        </div>
        <strong>
          Start with
          <br />
          what you know.
        </strong>
        <small>PDF · DOCX · text · more</small>
      </article>
      <article className="paper-widget widget-answer">
        <div className="widget-label">Ask your documents</div>
        <div className="widget-chat-line">
          <span>Q</span> What matters in these files?
        </div>
        <div className="widget-answer-copy">
          <Sparkles size={17} />{' '}
          <p>
            Find the answer, with the source right alongside it. <b>[1]</b>
          </p>
        </div>
        <div className="widget-source-strip">
          <span>
            <FileText size={14} /> Retrieved passage
          </span>
          <ArrowDownRight size={16} />
        </div>
      </article>
      <article className="paper-widget widget-vector">
        <div className="widget-label">Embeddings</div>
        <strong>
          384<span> dim</span>
        </strong>
        <div className="vector-lines" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
        <small>all-minilm · Ollama</small>
      </article>
      <article className="paper-widget widget-search">
        <div className="widget-label">Retrieval</div>
        <div className="search-orbit">
          <Search size={23} strokeWidth={1.35} />
          <i />
          <i />
          <i />
        </div>
        <strong>Better together.</strong>
        <small>Semantic + keyword search</small>
      </article>
      <article className="paper-widget widget-access">
        <div className="widget-label">Access</div>
        <div className="access-icon">
          <LockKeyhole size={23} strokeWidth={1.35} />
        </div>
        <strong>Yours to share.</strong>
        <small>Workspace + document permissions</small>
      </article>
      <article className="paper-widget widget-flow">
        <div className="widget-label">How it works</div>
        <div className="widget-flow-track">
          <span>
            <FileText size={19} />
          </span>
          <b />
          <span>
            <Database size={19} />
          </span>
          <b />
          <span>
            <Sparkles size={19} />
          </span>
        </div>
        <div className="widget-flow-captions">
          <span>DOCUMENT</span>
          <span>RETRIEVAL</span>
          <span>ANSWER</span>
        </div>
      </article>
      <article className="paper-widget widget-local">
        <div className="widget-label">Inference</div>
        <div className="widget-local-icon">
          <GitBranch size={23} />
        </div>
        <strong>Run local.</strong>
        <small>Powered by Ollama</small>
      </article>
    </div>
  );
}

export function LandingPage() {
  return (
    <main className="editorial paper-landing">
      <LandingMotion />
      <nav className="ed-nav paper-nav" aria-label="Main navigation">
        <Link className="paper-logo" href="/" aria-label="Context home">
          <span>
            <Layers3 size={17} />
          </span>
          context
        </Link>
        <div>
          <Link href="/simulation">How it works</Link>
          <Link className="paper-nav-button" href="/app">
            Sign in
            <ArrowRight size={15} />
          </Link>
        </div>
      </nav>
      <section className="paper-hero">
        <div className="paper-hero-copy">
          <h1>
            Find answers in
            <br />
            <em>your documents</em>
          </h1>
          <p>
            Make your documents easier to explore. Ask a question, find the relevant passages, and
            see where the answer came from.
          </p>
          <div className="paper-hero-actions">
            <Link className="paper-button" href="/app">
              Start with your documents <ArrowRight size={17} />
            </Link>
            <a
              className="paper-github-button"
              href="https://github.com/Dheerajjha451/Local-LLM-RAG"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Github size={18} aria-hidden="true" /> View on GitHub
            </a>
          </div>
          <div className="paper-hero-note">
            <span>
              <Check size={13} />
            </span>{' '}
            Your documents. Your workspace.
          </div>
        </div>
        <div className="paper-board-wrap">
          <PaperWorkspace />
          <div className="paper-board-caption">
            <span>THE CONTEXT WORKSPACE</span>
            <span>AN ILLUSTRATED VIEW · 01 / 03</span>
          </div>
        </div>
      </section>
      <section className="paper-how" id="how-it-works">
        <div className="paper-section-head">
          <div>
            <h2>
              From a file
              <br />
              to a <em>clearer answer.</em>
            </h2>
          </div>
          <p>
            A thoughtful path from the information you already have to the things you need to know.
          </p>
        </div>
        <div className="paper-step-grid">
          {process.map(({ number, title, detail, icon: Icon }) => (
            <article className="paper-step" key={number}>
              <div className="paper-step-top">
                <span>{number} / 04</span>
                <Icon size={21} strokeWidth={1.4} />
              </div>
              <div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
              <ArrowDownRight size={18} strokeWidth={1.4} />
            </article>
          ))}
        </div>
        <Link className="paper-text-arrow" href="/simulation">
          Walk through the interactive simulation <ArrowRight size={16} />
        </Link>
      </section>
      <section className="paper-intro-line">
        <span>MADE FOR THE WAY YOU THINK</span>
        <p className="paper-tagline" aria-label="Less searching. More understanding.">
          <span className="paper-tagline-word" aria-hidden="true">
            Less
          </span>{' '}
          <span className="paper-tagline-word" aria-hidden="true">
            searching.
          </span>
          <br />
          <span className="paper-tagline-word" aria-hidden="true">
            More
          </span>{' '}
          <span className="paper-tagline-word" aria-hidden="true">
            understanding.
          </span>
        </p>
        <ArrowDownRight size={28} strokeWidth={1.25} />
      </section>
      <section className="paper-model-section">
        <div className="paper-model-copy">
          <h2>
            Small models.
            <br />
            <em>Thoughtful answers.</em>
          </h2>
          <p>
            Context combines local inference with hybrid search and retrieval that respects document
            permissions, so the focus stays on the information you can access.
          </p>
          <Link className="paper-text-arrow" href="/simulation">
            Explore the architecture <ArrowRight size={16} />
          </Link>
        </div>
        <div className="paper-model-grid">
          <article>
            <span>01 / EMBEDDING</span>
            <Database size={21} />
            <strong>all-minilm</strong>
            <p>384-dimensional vectors</p>
            <small>LOCAL · OLLAMA</small>
          </article>
          <article>
            <span>02 / GENERATION</span>
            <Sparkles size={21} />
            <strong>Qwen 2.5</strong>
            <p>1.5B parameter model</p>
            <small>LOCAL · OLLAMA</small>
          </article>
          <article className="paper-model-wide">
            <span>03 / SEARCH</span>
            <strong>Words meet meaning.</strong>
            <p>BM25 and semantic retrieval work together to find useful passages.</p>
            <div className="model-bars" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
          </article>
        </div>
      </section>
      <section className="paper-faq" aria-labelledby="paper-faq-title">
        <div className="paper-faq-head">
          <h2 id="paper-faq-title">
            A few things
            <br />
            worth knowing
          </h2>
          <p>Helpful details before you get started.</p>
        </div>
        <div className="paper-faq-list">
          <details>
            <summary>What can I upload?</summary>
            <p>
              Text files, PDFs with selectable text, documents, spreadsheets, and images containing
              text. Each upload is limited to 10 MB.
            </p>
          </details>
          <details>
            <summary>Who can access my documents?</summary>
            <p>
              Documents are private by default. Workspace members need ownership or an explicit
              document grant to access a file.
            </p>
          </details>
          <details>
            <summary>Where do the models run?</summary>
            <p>
              The default embedding and answer models run through Ollama on the host you configure.
              A remote host receives the text sent to it.
            </p>
          </details>
          <details>
            <summary>How are sources shown?</summary>
            <p>
              Each answer includes a list of retrieved passages with document and chunk IDs. Check
              the passages to verify the answer.
            </p>
          </details>
          <details>
            <summary>Can I update a document?</summary>
            <p>
              Yes. Upload a new version of an owned document. The previous version remains
              searchable until the update is published.
            </p>
          </details>
          <details>
            <summary>What does the simulation show?</summary>
            <p>
              The public simulation illustrates the workflow in your browser. Its database, vectors,
              permissions, and answers are examples rather than live operations.
            </p>
          </details>
        </div>
      </section>
      <section className="paper-cta">
        <div>
          <h2>
            Good questions start
            <br />
            <em>with your documents.</em>
          </h2>
          <p>A quieter way to get to what matters.</p>
        </div>
        <Link className="paper-button" href="/app">
          Start with your documents <ArrowRight size={17} />
        </Link>
      </section>
      <footer className="paper-footer">
        <div className="paper-footer-brand">
          <Link className="paper-logo" href="/" aria-label="Context home">
            <span>
              <Layers3 size={17} />
            </span>
            context
          </Link>
          <p>Your documents, in context.</p>
        </div>
        <div className="paper-footer-links" aria-label="Footer navigation">
          <Link href="/simulation">
            How it works <ArrowRight size={14} />
          </Link>
          <Link href="/app">
            Sign in <ArrowRight size={14} />
          </Link>
          <a
            href="https://github.com/Dheerajjha451/Local-LLM-RAG"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github size={15} aria-hidden="true" /> GitHub
          </a>
        </div>
      </footer>
    </main>
  );
}
