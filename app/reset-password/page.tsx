import ResetPasswordForm from "./reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-12">
    <section className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
      <p className="text-sm font-semibold tracking-wide text-teal-700">CITY GO</p>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">إعادة تعيين كلمة المرور</h1>
      <p className="mt-2 text-sm text-slate-600">أدخل كلمة مرور جديدة لحسابك.</p>
      <ResetPasswordForm token={params.token ?? ""} />
    </section>
  </main>;
}
