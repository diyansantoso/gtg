"use client";

/**
 * Pengaturan Bot AI GTG — halaman tersendiri menu Bot AI,
 * diedit Diyan sendiri tanpa mengubah kode.
 * Persona model AI, sapaan, FAQ, jawaban tidak-paham, saklar
 * model AI, dan daftar
 * pertanyaan/respon buatan sendiri. Tersimpan JSON di app_settings
 * kunci bot_config; bot membacanya paling lambat 30 detik setelah simpan.
 */
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Btn, Card, CardBody, CardHeader, Field, FormActions, inputCls } from "./ui";
import { useStore } from "../lib/store";
import {
  BOT_CONFIG_KEY,
  BOT_CUSTOM_QA_MAX,
  normalizeBotConfig,
  type BotConfig,
  type BotCustomQa,
} from "../lib/bot/config";

const EMPTY_QA: BotCustomQa = { question: "", keywords: "", answerId: "", answerEn: "" };

export function BotSettings() {
  const { db, saveSettings } = useStore();
  const [config, setConfig] = useState<BotConfig>(() =>
    normalizeBotConfig(db.settings[BOT_CONFIG_KEY])
  );
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfig(normalizeBotConfig(db.settings[BOT_CONFIG_KEY]));
  }, [db.settings]);

  const set = <K extends keyof BotConfig>(key: K, value: BotConfig[K]) =>
    setConfig((c) => ({ ...c, [key]: value }));

  const setQa = (index: number, patch: Partial<BotCustomQa>) =>
    setConfig((c) => ({
      ...c,
      customQa: c.customQa.map((q, i) => (i === index ? { ...q, ...patch } : q)),
    }));

  async function save() {
    setBusy(true);
    setError("");
    const clean = normalizeBotConfig(config);
    const res = await saveSettings({ [BOT_CONFIG_KEY]: JSON.stringify(clean) });
    setBusy(false);
    if (res.ok) {
      setConfig(clean);
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    } else {
      setError(res.error || "Gagal menyimpan Pengaturan Bot AI.");
    }
  }

  return (
    <Card>
      <CardHeader
        title="Pengaturan Bot AI"
        subtitle="Atur sendiri pertanyaan dan respon bot di gtg.my.id tanpa mengubah kode. Kolom kosong memakai teks bawaan. Perubahan berlaku paling lambat 30 detik setelah disimpan."
      />
      <CardBody>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="space-y-5"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Sapaan / menu utama (Indonesia)" optional>
              <textarea rows={3} value={config.greetingId} onChange={(e) => set("greetingId", e.target.value)} className={inputCls} placeholder="Kosong = sapaan bawaan" />
            </Field>
            <Field label="Sapaan / menu utama (Inggris)" optional>
              <textarea rows={3} value={config.greetingEn} onChange={(e) => set("greetingEn", e.target.value)} className={inputCls} placeholder="Empty = default greeting" />
            </Field>
            <Field label="Isi menu FAQ (Indonesia)" optional>
              <textarea rows={4} value={config.faqId} onChange={(e) => set("faqId", e.target.value)} className={inputCls} placeholder="Kosong = FAQ bawaan" />
            </Field>
            <Field label="Isi menu FAQ (Inggris)" optional>
              <textarea rows={4} value={config.faqEn} onChange={(e) => set("faqEn", e.target.value)} className={inputCls} placeholder="Empty = default FAQ" />
            </Field>
            <Field label="Jawaban bila bot tidak paham (Indonesia)" optional>
              <textarea rows={2} value={config.unknownId} onChange={(e) => set("unknownId", e.target.value)} className={inputCls} placeholder="Kosong = bawaan" />
            </Field>
            <Field label="Jawaban bila bot tidak paham (Inggris)" optional>
              <textarea rows={2} value={config.unknownEn} onChange={(e) => set("unknownEn", e.target.value)} className={inputCls} placeholder="Empty = default" />
            </Field>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.aiEnabled}
            onClick={() => set("aiEnabled", !config.aiEnabled)}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
          >
            <span>
              <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Model AI untuk pertanyaan bebas</span>
              <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">
                Hanya pertanyaan yang tidak dikenali menu/aturan. Tetap butuh env BOT_AI_* di Vercel; matikan di sini bila ingin bot aturan saja.
              </span>
            </span>
            <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${config.aiEnabled ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-600"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${config.aiEnabled ? "left-6" : "left-1"}`} />
            </span>
          </button>

          <Field label="Persona model AI" optional>
            <textarea
              rows={5}
              value={config.aiPersona}
              onChange={(e) => set("aiPersona", e.target.value)}
              className={inputCls}
              placeholder="cth. Kamu asisten GTG COMPUTER yang ramah dan singkat. Panggil pelanggan dengan Kak. Hanya jawab seputar layanan GTG, arahkan booking ke WhatsApp."
            />
          </Field>
          <p className="-mt-3 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
            Persona menentukan siapa bot ini dan gaya jawabannya saat model AI menjawab pertanyaan bebas.
            Kosong memakai persona bawaan. Persona tidak bisa mengubah harga, garansi, dan aturan keamanan bot.
          </p>

          <div className="space-y-3">
            <div>
              <p className="text-sm font-bold text-navy-700 dark:text-slate-50">Pertanyaan &amp; Respon Buatan Sendiri</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400 dark:text-slate-500">
                Enam pertanyaan pertama tampil sebagai tombol di menu utama chat. Kata kunci membuat bot menjawab
                otomatis bila pelanggan mengetik kata itu, contoh kata kunci: jemput, antar, pickup.
                Jawaban Inggris boleh kosong, nanti memakai jawaban Indonesia.
              </p>
            </div>
            {config.customQa.map((qa, i) => (
              <div key={i} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Pertanyaan {i + 1}</p>
                  <Btn
                    type="button"
                    variant="outline"
                    onClick={() => setConfig((c) => ({ ...c, customQa: c.customQa.filter((_, j) => j !== i) }))}
                  >
                    <Trash2 className="h-4 w-4" /> Hapus
                  </Btn>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Pertanyaan (tombol di chat)">
                    <input value={qa.question} onChange={(e) => setQa(i, { question: e.target.value })} className={inputCls} placeholder="cth. Bisa jemput perangkat?" />
                  </Field>
                  <Field label="Kata kunci pemicu (pisah koma)" optional>
                    <input value={qa.keywords} onChange={(e) => setQa(i, { keywords: e.target.value })} className={inputCls} placeholder="cth. jemput, antar, pickup" />
                  </Field>
                  <Field label="Respon / jawaban (Indonesia)">
                    <textarea rows={3} value={qa.answerId} onChange={(e) => setQa(i, { answerId: e.target.value })} className={inputCls} placeholder="Jawaban bot untuk pertanyaan ini" />
                  </Field>
                  <Field label="Respon / jawaban (Inggris)" optional>
                    <textarea rows={3} value={qa.answerEn} onChange={(e) => setQa(i, { answerEn: e.target.value })} className={inputCls} placeholder="Empty = use Indonesian answer" />
                  </Field>
                </div>
              </div>
            ))}
            {config.customQa.length < BOT_CUSTOM_QA_MAX && (
              <Btn
                type="button"
                variant="outline"
                onClick={() => setConfig((c) => ({ ...c, customQa: [...c.customQa, { ...EMPTY_QA }] }))}
              >
                <Plus className="h-4 w-4" /> Tambah Pertanyaan
              </Btn>
            )}
          </div>

          {error && <p className="text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>}
          {saved && (
            <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              Pengaturan Bot AI tersimpan. Coba chat di gtg.my.id atau it.gtg.my.id/bot-demo.html.
            </p>
          )}
          <FormActions inModal={false}>
            <Btn type="submit" variant="navy" disabled={busy} className="flex-1">
              {busy ? "Menyimpan…" : "Simpan Pengaturan Bot AI"}
            </Btn>
          </FormActions>
        </form>
      </CardBody>
    </Card>
  );
}
