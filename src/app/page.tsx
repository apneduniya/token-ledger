import { Dashboard } from "@/components/dashboard";
import { getUsage } from "@/lib/data";

export const revalidate = 60;
export const maxDuration = 60;

export default async function Page() {
  return (
    <main className="min-h-dvh">
      <Dashboard data={await getUsage(60)} />
    </main>
  );
}
