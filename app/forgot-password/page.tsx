"use client";

import { useState } from "react";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      setMessage(response.status === 202
        ? data.message
        : "تعذر تنفيذ الطلب حالياً. حاول مرة أخرى بعد قليل.");
    } catch {
      setMessage("تعذر الاتصال بالخدمة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-12">
    <section className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
      <p className="text-sm font-semibold tracking-wide text-teal-700">CITY GO</p>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">استعادة كلمة المرور</h1>
      <p className="mt-2 text-sm text-slate-600">اكتب البريد الإلكتروني المرتبط بحسابك. إذا كان الحساب مؤهلاً، سنرسل تعليمات الاستعادة.</p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <label className="block text-sm font-medium text-slate-700">البريد الإلكتروني أو رقم الهاتف
          <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" type="text" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required maxLength={254} />
        </label>
        <button className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy} type="submit">{busy ? "جارٍ الإرسال..." : "إرسال تعليمات الاستعادة"}</button>
      </form>
      {message ? <p role="status" className="mt-4 text-sm text-slate-700">{message}</p> : null}
      <a className="mt-6 inline-block text-sm font-semibold text-teal-700" href="/workspace">العودة لتسجيل الدخول</a>
    </section>
  </main>;
}
