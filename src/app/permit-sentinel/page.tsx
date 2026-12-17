import Navbar from "@/components/Navbar";
import PermitSentinel from "@/components/PermitSentinel";

export default function PermitSentinelPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <PermitSentinel />
      </main>
    </div>
  );
}