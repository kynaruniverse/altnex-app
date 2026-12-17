import Navbar from "@/components/Navbar";
import OtdrAuditor from "@/components/OtdrAuditor";

export default function OtdrAuditorPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <OtdrAuditor />
      </main>
    </div>
  );
}