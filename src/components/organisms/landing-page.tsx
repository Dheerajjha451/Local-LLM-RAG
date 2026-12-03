import { LandingMotion } from '@/components/atoms/landing-motion';
import Image from 'next/image';
import Link from 'next/link';

import { features, stages } from '@/constants/landing';

export function LandingPage() {
  return (
    <main className="editorial">
      <LandingMotion />
      <nav className="ed-nav">
        <Link className="ed-logo" href="/">
          context
        </Link>
        <div>
          <Link href="/simulation">How it works</Link>
          <Link className="ed-button dark" href="/app">
            Sign in
          </Link>
        </div>
      </nav>
      <section className="ed-hero">
        <span className="ed-kicker">LOCAL DOCUMENT INTELLIGENCE</span>
        <div className="ed-hero-grid">
          <h1>
            Ask better questions
            <br />
            of the <em>documents</em>
            <br />
            you already have.
          </h1>
          <div>
            <p>
              Context turns private files into a searchable workspace. Indexed passages live in
              Supabase; Ollama handles embeddings and answers.
            </p>
            <Link className="ed-button accent" href="/app">
              Start with your documents
            </Link>
            <Link className="ed-text-link" href="/simulation">
              Try the interactive walkthrough
            </Link>
          </div>
        </div>
        <p className="ed-note">Your workspace starts empty. Add only the files you choose.</p>
        <div className="ed-hero-image">
          <Image
            src="/figma/documents.png"
            alt="Documents connecting to a retrieved answer"
            fill
            priority
            sizes="100vw"
          />
        </div>
        <div className="ed-captions">
          <span>YOUR DOCUMENTS</span>
          <span>RETRIEVED CONTEXT</span>
          <span>GROUNDED ANSWERS</span>
        </div>
      </section>
      <section className="ed-features">
        <div className="ed-inner">
          <span className="ed-kicker">BUILT AROUND YOUR SOURCES</span>
          <h2>Private files. Connected knowledge.</h2>
          <div className="ed-cards">
            {features.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <div className="ed-feature-art">
                  <div className="ed-art-card">
                    <Icon size={36} />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="ed-workflow">
        <span className="ed-kicker">THE WORKFLOW</span>
        <div className="ed-heading">
          <h2>From file to cited answer.</h2>
          <p>
            Follow the path from an uploaded document to an answer supported by source passages.
          </p>
        </div>
        <div className="ed-stages">
          {stages.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <div className="ed-stage">
                <Icon size={28} />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <Link className="ed-text-link" href="/simulation">
          Explore the interactive simulation
        </Link>
      </section>
      <section className="ed-models" id="models">
        <div className="ed-inner ed-model-grid">
          <div>
            <span className="ed-kicker">LOCAL MODELS</span>
            <h2>
              Local inference,
              <br />
              practical models.
            </h2>
            <p>
              all-minilm creates 384-dimensional vectors for pgvector. Qwen writes answers using
              retrieved passages. Both run through Ollama.
            </p>
            <div className="ed-core">
              <Image
                src="/figma/local-core.png"
                alt="Local inference processor"
                fill
                sizes="50vw"
              />
            </div>
          </div>
          <div className="ed-model-cards">
            <article>
              <span className="ed-kicker">EMBEDDING MODEL</span>
              <h3>all-minilm</h3>
              <p>384-dimensional vectors</p>
              <small>Ollama · pgvector</small>
            </article>
            <article>
              <span className="ed-kicker">ANSWER MODEL</span>
              <h3>qwen2.5:1.5b</h3>
              <p>Grounded in retrieved passages</p>
              <small>Ollama · text with citations</small>
            </article>
          </div>
        </div>
      </section>
      <section className="ed-cta">
        <div>
          <h2>Start with your documents.</h2>
          <p>Your workspace starts empty. Add only the files you choose.</p>
        </div>
        <Link className="ed-button accent" href="/app">
          Sign in
        </Link>
      </section>
      <footer className="ed-footer">
        <div>
          <strong>context</strong>
          <p>Your documents, in context.</p>
        </div>
        <Link href="/simulation">How it works</Link>
        <a href="#models">Local models</a>
      </footer>
    </main>
  );
}
