"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";

/**
 * Assistant replies are Markdown (plain text is Markdown too). Raw HTML in the
 * model's words is never rendered — react-markdown drops it by default.
 */
const components: Components = {
  p: ({ children }) => <p className="mb-2 break-words last:mb-0">{children}</p>,
  h1: ({ children }) => <h1 className="mb-1.5 mt-3 text-lg font-extrabold first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-1.5 mt-3 text-base font-extrabold first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1.5 mt-3 text-[15px] font-extrabold first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mb-1.5 mt-2 text-[15px] font-bold first:mt-0">{children}</h4>,
  strong: ({ children }) => <strong className="font-extrabold">{children}</strong>,
  em: ({ children }) => <em>{children}</em>,
  del: ({ children }) => <del className="text-muted">{children}</del>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 ps-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 ps-5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="break-words marker:text-muted">{children}</li>,
  code: ({ children, className }) => <code className={`rounded-md bg-surface-2 px-1.5 py-0.5 text-[13px] ${className ?? ""}`}>{children}</code>,
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-control border border-line bg-surface-2 p-3 text-[12px] leading-6 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>
  ),
  blockquote: ({ children }) => <blockquote className="my-2 border-s-[3px] border-line ps-3 text-muted">{children}</blockquote>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer noopener" className="break-words text-primary-text underline decoration-line underline-offset-2 hover:text-primary">
      {children}
    </a>
  ),
  hr: () => <hr className="my-3 border-line" />,
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto rounded-control border border-line">
      <table className="w-full border-collapse text-[13px]">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface-2">{children}</thead>,
  th: ({ children }) => <th className="border-b border-line px-3 py-1.5 text-start font-bold">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-1.5 align-top last:border-b-0">{children}</td>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `node` must not reach the DOM.
  input: ({ node, checked, ...props }) => <input {...props} type="checkbox" checked={checked} readOnly className="accent-primary" />,
};

export function ReplyText({ text }: { text: string }) {
  return (
    <div dir="auto" className="break-words text-[15px] leading-7">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
