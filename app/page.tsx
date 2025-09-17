import N8nBidConsole from "./components/N8nBidConsole";

export default function Page() {
  return (
    <main className="min-h-dvh p-6">
      {/* Fixed proxy, completely not relying on NEXT_PUBLIC_* */}
      <N8nBidConsole defaultWebhookUrl="/api/n8n-proxy" />
      <section className="mt-8 text-xs opacity-60">
        <p>Proxy is enabled by default. Set N8N_WEBHOOK_URL in .env.local.</p>
      </section>
    </main>
  );
}
