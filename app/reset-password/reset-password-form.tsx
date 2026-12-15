"use client";

import { useState } from "react";

export default function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) { setMessage("رابط إعادة التعيين غير صالح."); return; }
    if (password !== confirm) { setMessage("كلمتا المرور غير متطابقتين."); return; }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      setMessage(response.ok
        ? "تم تغيير كلمة المرور وإلغاء الجلسات السابقة. يمكنك تسجيل الدخول."
        : data.error === "INVALID_PASSWORD"
          ? "كلمة المرور لا تحقق متطلبات الأمان."
          : data.error === "INVALID_OR_EXPIRED"
            ? "الرابط منتهي أو مستخدم من قبل."
            : "تعذر تغيير كلمة المرور حالياً.");
      if (response.ok) { setPassword(""); setConfirm(""); }
    } catch {
      setMessage("تعذر الاتصال بالخدمة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="mt-6 space-y-4" onSubmit={submit}>
    <label className="block text-sm font-medium text-slate-700">كلمة المرور الجديدة
      <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
    </label>
    <label className="block text-sm font-medium text-slate-700">تأكيد كلمة المرور
      <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
    </label>
    <button className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy} type="submit">{busy ? "جارٍ الحفظ..." : "حفظ كلمة المرور"}</button>
    {message ? <p role="status" className="text-sm text-slate-700">{message}</p> : null}
  </form>;
}
