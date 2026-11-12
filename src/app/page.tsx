import { Dashboard } from "@/components/dashboard";
import { usage } from "@/lib/data";

export default function Page() {
  return (
    <main className="min-h-dvh">
      <Dashboard data={usage} />
    </main>
  );
}
