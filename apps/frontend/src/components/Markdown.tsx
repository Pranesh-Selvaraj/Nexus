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
import { diffStats, parseDiff } from '../features/chat/diff';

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
        code: CodeOrDiff,
      }}
    >
      {rendered}
    </ReactMarkdown>
  );
});

/**
 * A fenced ```diff block is a change, not code: render it with added and removed
 * lines distinguishable at a glance. Everything else stays a code block.
 */
function CodeOrDiff({
  node: _node,
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<'code'> & { node?: unknown }) {
  const language = /language-(\w+)/.exec(className ?? '')?.[1];
  if (language !== 'diff') {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }
  // rehype-highlight turns each line into an element, so the children are React
  // nodes, not a string: flatten them back to the source text.
  const body = toText(children);
  const lines = parseDiff(body);
  const stats = diffStats(lines);
  return (
    <span className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-wider text-zinc-500">
        {stats.added} added · {stats.removed} removed
      </span>
      {lines.map((line, index) => (
        <span
          key={index}
          className={`block whitespace-pre ${
            line.kind === 'add'
              ? 'bg-emerald-950/40 text-emerald-200'
              : line.kind === 'remove'
                ? 'bg-red-950/40 text-red-200'
                : line.kind === 'hunk'
                  ? 'text-nexus-300'
                  : line.kind === 'meta'
                    ? 'text-zinc-500'
                    : 'text-zinc-300'
          }`}
        >
          <span
            aria-hidden
            className="inline-block w-4 select-none text-zinc-600"
          >
            {line.kind === 'add' ? '+' : line.kind === 'remove' ? '-' : ' '}
          </span>
          {line.text}
        </span>
      ))}
    </span>
  );
}

/** Flatten React children (including highlight elements) to their text. */
function toText(node: unknown): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  const children = (node as { props?: { children?: unknown } }).props?.children;
  return children === undefined ? '' : toText(children);
}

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
