import React from "react";

interface FormattedChatTextProps {
  text: string;
  isUser?: boolean;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, _italic_, or *italic* safely without HTML injection
  const pattern = /(\*\*[^*]+\*\*|_[^_]+_|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${partIdx}`} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (
      (token.startsWith("_") && token.endsWith("_")) ||
      (token.startsWith("*") && token.endsWith("*"))
    ) {
      nodes.push(
        <em key={`${keyPrefix}-i-${partIdx}`} className="italic opacity-85">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
    partIdx += 1;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export function FormattedChatText({ text, isUser = false }: FormattedChatTextProps) {
  if (isUser) {
    return <span className="whitespace-pre-wrap break-words">{text}</span>;
  }

  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={`sp-${idx}`} className="h-1" aria-hidden="true" />;
        }

        const bulletMatch = line.match(/^(?:•|-|\*)\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={`li-${idx}`} className="flex items-start gap-2 pl-0.5">
              <span
                className="w-1.5 h-1.5 rounded-full bg-current opacity-45 mt-[7px] shrink-0"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 leading-relaxed">
                {renderInline(bulletMatch[1], `li-${idx}`)}
              </span>
            </div>
          );
        }

        const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
        if (headingMatch) {
          return (
            <div key={`hd-${idx}`} className="font-semibold leading-snug pt-0.5">
              {renderInline(headingMatch[1], `hd-${idx}`)}
            </div>
          );
        }

        return (
          <p key={`p-${idx}`} className="leading-relaxed">
            {renderInline(rawLine, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
