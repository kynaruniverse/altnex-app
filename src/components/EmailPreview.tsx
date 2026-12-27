interface Props {
  subject: string;
  body: string;
  copied: boolean;
  onCopy: () => void;
}

export default function EmailPreview({ subject, body, copied, onCopy }: Props) {
  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-lg font-semibold">Client Progress Email</h2>
        <button
          onClick={onCopy}
          className="bg-gold hover:bg-gold-hl text-neutral-950 px-3 py-1.5 rounded-md text-sm font-medium transition-colors"
        >
          {copied ? "✓ Copied" : "📋 Copy Email"}
        </button>
      </div>
      <div className="bg-app-bg border border-app-border rounded-md p-3 mb-3">
        <div className="text-xs text-neutral-400 mb-1">Subject</div>
        <div className="text-sm font-medium">{subject}</div>
      </div>
      <div className="bg-app-bg border border-app-border rounded-md p-3">
        <div className="text-xs text-neutral-400 mb-1">Body</div>
        <pre className="text-sm whitespace-pre-wrap font-mono text-neutral-200">{body}</pre>
      </div>
    </div>
  );
}