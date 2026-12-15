"use client";

import { useEffect, useState } from "react";

export default function VerifyEmailForm({ token }: { token: string }) {
  const [message, setMessage] = useState("جارٍ التحقق من الرابط...");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let active = true;
    if (!token) {
      setMessage("رابط التفعيل غير صالح أو غير مكتمل.");
      setBusy(false);
      return;
    }
    fetch("/api/v1/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      credentials: "same-origin",
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!active) return;
      setMessage(response.ok
        ? "تم تأكيد البريد الإلكتروني بنجاح. يمكنك تسجيل الدخول الآن."
        : data.error === "INVALID_OR_EXPIRED"
          ? "انتهت صلاحية الرابط أو تم استخدامه. اطلب رسالة تفعيل جديدة."
          : "تعذر تأكيد البريد حالياً. حاول مرة أخرى.");
    }).catch(() => {
      if (active) setMessage("تعذر الاتصال بالخدمة. حاول مرة أخرى.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [token]);

  return <div className="mt-6">
    <p role="status" className="text-sm text-slate-700">{message}</p>
    {busy ? <p className="mt-3 text-xs text-slate-500">يرجى الانتظار...</p> : null}
    <a className="mt-6 inline-flex rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white" href="/workspace">الانتقال إلى CITY GO</a>
  </div>;
}
