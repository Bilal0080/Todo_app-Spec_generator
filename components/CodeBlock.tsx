
import React, { useState } from 'react';
import { CheckIcon } from './Icons';

interface CodeBlockProps {
  code: string;
  language: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group rounded-md overflow-hidden bg-slate-900 border border-slate-700 my-4">
      <div className="flex justify-between items-center px-4 py-2 bg-slate-800 border-b border-slate-700">
        <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">{language}</span>
        <button 
          onClick={handleCopy}
          className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1"
        >
          {copied ? <><CheckIcon /> Copied!</> : 'Copy Code'}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-sm code-font leading-relaxed text-indigo-300">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export default CodeBlock;
