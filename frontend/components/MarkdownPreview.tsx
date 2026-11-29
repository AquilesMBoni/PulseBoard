"use client";
import type { ReactNode } from "react";

/** Renderizador Markdown leve e seguro (sem dangerouslySetInnerHTML) para critérios de aceite e notas. */
export function MarkdownPreview({ source }: { source: string }) {
  if (!source.trim()) {
    return <p className="muted-text">Nenhuma descrição informada.</p>;
  }

  const lines = source.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`${keyPrefix}-ul`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (/^[-*]\s+/.test(line.trim())) {
      listItems.push(line.trim().replace(/^[-*]\s+/, ""));
      return;
    }
    flushList(`b-${idx}`);

    if (!line.trim()) return;
    if (line.startsWith("### ")) {
      blocks.push(<h4 key={idx} className="md-h">{renderInline(line.slice(4))}</h4>);
    } else if (line.startsWith("## ")) {
      blocks.push(<h3 key={idx} className="md-h">{renderInline(line.slice(3))}</h3>);
    } else if (line.startsWith("# ")) {
      blocks.push(<h2 key={idx} className="md-h">{renderInline(line.slice(2))}</h2>);
    } else if (line.startsWith("> ")) {
      blocks.push(<blockquote key={idx} className="md-quote">{renderInline(line.slice(2))}</blockquote>);
    } else {
      blocks.push(<p key={idx} className="md-p">{renderInline(line)}</p>);
    }
  });
  flushList("end");

  return <div className="md-body">{blocks}</div>;
}

function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={i} className="md-code">{part.slice(1, -1)}</code>;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      return (
        <a key={i} href={linkMatch[2]} target="_blank" rel="noopener noreferrer">
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}
