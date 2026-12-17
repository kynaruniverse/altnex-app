import Navbar from "@/components/Navbar";
import CommandCenter from "@/components/CommandCenter";

export default function CommandCenterPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <CommandCenter />
      </main>
    </div>
  );
}