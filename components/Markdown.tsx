import React from 'react';

// Minimal Markdown renderer: headings, bullet / numbered lists and bold.
const renderInline = (text: string) =>
  text.split(/(\*\*.*?\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );

export const MarkdownRenderer: React.FC<{ content: string }> = ({ content }) => (
  <div className="text-sm space-y-1.5">
    {content.split('\n').map((line, index) => {
      const heading = line.match(/^#{1,6}\s+(.*)/);
      if (heading) return <p key={index} className="font-semibold mt-2">{renderInline(heading[1])}</p>;
      const bullet = line.match(/^\s*[*-]\s+(.*)/);
      if (bullet) return <p key={index} className="pl-4 relative"><span className="absolute left-0">•</span>{renderInline(bullet[1])}</p>;
      const numbered = line.match(/^\s*(\d+)\.\s+(.*)/);
      if (numbered) return <p key={index} className="pl-5 relative"><span className="absolute left-0">{numbered[1]}.</span>{renderInline(numbered[2])}</p>;
      if (!line.trim()) return <div key={index} className="h-1" />;
      return <p key={index}>{renderInline(line)}</p>;
    })}
  </div>
);
