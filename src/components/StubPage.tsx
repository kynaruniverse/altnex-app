export default function StubPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-neutral-400 mt-1">{description}</p>
      </div>
      <div className="bg-neutral-900 border border-dashed border-neutral-700 rounded-lg p-10 text-center">
        <div className="text-3xl mb-2">🚧</div>
        <div className="font-medium">Coming soon</div>
        <p className="text-sm text-neutral-500 mt-1 max-w-md mx-auto">
          This page is a placeholder in the desktop shell. It will be built in a later phase.
        </p>
      </div>
    </div>
  );
}