"use client";

/**
 * Halaman Pengaturan Bot AI tersendiri (menu Bot AI, khusus Admin).
 * Semua pengaturan bot chat gtg.my.id ada di sini — persona model AI,
 * sapaan, FAQ, pertanyaan/respon buatan sendiri, dan saklar AI —
 * terpisah dari menu Pengaturan umum usaha.
 */
import { useEffect, useState } from "react";
import { Bot, ExternalLink } from "lucide-react";
import { Shell } from "../../components/Shell";
import { BotSettings } from "../../components/BotSettings";
import { Btn, Card, CardBody, CardHeader, Empty, PageTitle } from "../../components/ui";
import { getSupabase } from "../../lib/supabase";
import { useStore } from "../../lib/store";

export default function BotAiPage() {
  const { user } = useStore();
  const [status, setStatus] = useState<{
    aiConfigured?: boolean;
    aiEnabled?: boolean;
  } | null>(null);

  const [testResult, setTestResult] = useState("");
  const [testing, setTesting] = useState(false);

  async function testAi() {
    setTesting(true);
    setTestResult("");
    try {
      const sb = getSupabase();
      const { data } = sb
        ? await sb.auth.getSession()
        : { data: { session: null } };
      const token = data.session?.access_token;
      const res = await fetch("/api/bot/ai-test", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const d = await res.json().catch(() => null);
      if (d?.ok) {
        setTestResult(
          `Model AI jalan (${d.host}, model ${d.model}). Contoh jawaban: ${d.answer}`
        );
      } else {
        setTestResult(
          `Model AI belum jalan${d?.model ? ` (model ${d.model})` : ""}: ${d?.error || "tidak dikenal"}. ` +
            "401 = kunci salah, 404 = nama model tidak ada, 429 = batas gratis tercapai. Perbaiki env di Vercel lalu redeploy."
        );
      }
    } catch {
      setTestResult("Gagal menghubungi server untuk tes model AI.");
    } finally {
      setTesting(false);
    }
  }

  useEffect(() => {
    fetch("/api/bot/chat")
      .then((r) => r.json())
      .then((d) => setStatus(d))
      .catch(() => setStatus(null));
  }, []);

  if (user && user.role !== "admin") {
    return (
      <Shell>
        <PageTitle title="Bot AI" />
        <Card>
          <Empty text="Menu ini khusus Admin. Akun Teknisi tidak dapat mengatur bot AI." />
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <PageTitle
        title="Bot AI"
        subtitle="Pengaturan bot chat gtg.my.id: persona model AI, sapaan, FAQ, pertanyaan dan respon buatan sendiri."
      />
      <div className="space-y-5">
        <BotSettings />
        <Card>
          <CardHeader
            title="Model AI (OpenRouter / penyedia lain)"
            subtitle="Kunci model AI tidak disimpan di halaman ini, supaya tidak bocor. Isi sendiri di Vercel, lalu redeploy."
          />
          <CardBody className="space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <p className="flex items-start gap-2">
              <Bot className="mt-0.5 h-5 w-5 shrink-0 text-brand dark:text-sky2" />
              <span>
                Di Vercel project it.gtg.my.id → Settings → Environment Variables, isi{" "}
                <code className="font-bold">BOT_AI_BASE_URL</code> (cth. https://openrouter.ai/api/v1),{" "}
                <code className="font-bold">BOT_AI_API_KEY</code> (kunci kamu sendiri), dan{" "}
                <code className="font-bold">BOT_AI_MODEL</code> (nama model, cth. model gratis berakhiran :free),
                lalu redeploy. Jangan kirim kunci lewat chat.
              </span>
            </p>
            {status && (
              <p className="rounded-2xl bg-slate-50 px-4 py-3 font-semibold dark:bg-slate-800/60">
                Status sekarang: env model AI{" "}
                {status.aiConfigured ? "sudah terisi" : "belum terisi"} · saklar Model AI{" "}
                {status.aiEnabled ? "menyala" : "mati (nyalakan di pengaturan di atas lalu simpan)"}.
                Pertanyaan bebas hanya dijawab model AI bila dua-duanya beres.
              </p>
            )}
            <p>
              Selama env itu belum lengkap, bot tetap jalan dengan menu, booking, cek status, FAQ, dan
              pertanyaan/respon buatan sendiri di atas. Model AI hanya menjawab pertanyaan bebas yang
              tidak dikenali aturan, mengikuti persona yang kamu atur.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Btn type="button" variant="navy" disabled={testing} onClick={() => void testAi()}>
                {testing ? "Mengetes…" : "Tes Model AI"}
              </Btn>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                Menampilkan jawaban contoh atau error penyedia persisnya.
              </span>
            </div>
            {testResult && (
              <p className="rounded-2xl bg-slate-50 px-4 py-3 font-semibold dark:bg-slate-800/60">
                {testResult}
              </p>
            )}
            <p>
              <a
                href="/bot-demo.html"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 font-bold text-brand hover:underline dark:text-sky2"
              >
                Coba chat bot <ExternalLink className="h-4 w-4" />
              </a>
            </p>
          </CardBody>
        </Card>
      </div>
    </Shell>
  );
}
