import { memo, useRef, useState, type ComponentPropsWithoutRef } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github-dark.css';

import {
  linkifyCitations,
  parseCitationHref,
} from '../features/chat/citations';

/**
 * Shared Markdown renderer for chat answers.
 *
 * GFM (tables, task lists) + KaTeX math + syntax highlighting, with a copy
 * button on code blocks and safe external links. Memoized so completed
 * messages are not re-rendered while another message streams.
 *
 * When `onCitationClick` is provided, `[n]` markers become buttons that open
 * the evidence for that source instead of inert text: an answer is something
 * you can check, not something you can only read.
 */
export const Markdown = memo(function Markdown({
  content,
  onCitationClick,
}: {
  content: string;
  onCitationClick?: (citationNumber: number) => void;
}) {
  const rendered = onCitationClick ? linkifyCitations(content) : content;
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex, rehypeHighlight]}
      components={{
        a: ({ node: _node, href, children, ...props }) => {
          const citation = parseCitationHref(href);
          if (citation != null && onCitationClick) {
            return (
              <button
                type="button"
                onClick={() => onCitationClick(citation)}
                aria-label={`Open source ${citation}`}
                title={`Open source ${citation}`}
                className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded border border-nexus-700/60 bg-nexus-950/60 px-1 align-super font-mono text-[10px] leading-none text-nexus-300 transition-colors hover:border-nexus-500 hover:text-nexus-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-nexus-400"
              >
                {children}
              </button>
            );
          }
          return (
            <a
              {...props}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-nexus-300 underline underline-offset-2"
            />
          );
        },
        img: ({ node: _node, ...props }) => (
          <img {...props} loading="lazy" className="my-2 max-w-full rounded" />
        ),
        pre: CodeBlock,
      }}
    >
      {rendered}
    </ReactMarkdown>
  );
});

function CodeBlock({
  node: _node,
  children,
  ...props
}: ComponentPropsWithoutRef<'pre'> & { node?: unknown }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  function copy(): void {
    const text = ref.current?.textContent ?? '';
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="group relative">
      <pre ref={ref} {...props}>
        {children}
      </pre>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy code"
        className="absolute right-2 top-2 rounded border border-zinc-700 bg-zinc-900/90 px-2 py-1 text-[10px] text-zinc-400 opacity-0 transition-opacity hover:text-zinc-200 focus:opacity-100 group-hover:opacity-100"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
