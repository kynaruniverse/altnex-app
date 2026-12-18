import Navbar from "@/components/Navbar";
import SettingsPanel from "@/components/SettingsPanel";

export default function SettingsPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 py-6">
        <SettingsPanel />
      </main>
    </div>
  );
}