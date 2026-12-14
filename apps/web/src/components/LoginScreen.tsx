"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PsiLogo } from "@/components/Icons";
import { DRIVER_ACCOUNT } from "@/lib/finevu-session";

export function LoginScreen() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push("/dashboard");
  };

  return (
    <main className="min-h-dvh bg-navy lg:bg-[#e8eef6] lg:p-6">
      <div className="mx-auto grid min-h-dvh max-w-[1120px] overflow-hidden bg-white shadow-[0_28px_80px_rgba(10,29,52,.18)] lg:min-h-[calc(100dvh-48px)] lg:grid-cols-[1.02fr_.98fr] lg:rounded-[28px]">
        <section className="relative overflow-hidden bg-[linear-gradient(145deg,#071a31_0%,#103763_58%,#1f66ae_100%)] px-6 pt-7 pb-12 text-white sm:px-8 lg:flex lg:min-h-full lg:flex-col lg:p-10">
          <div aria-hidden className="absolute -top-32 -right-20 size-[340px] rounded-full border border-white/[.08]" />
          <div aria-hidden className="absolute top-[45%] -left-40 size-[400px] rounded-full border border-blue-200/[.08]" />
          <div className="relative flex items-center justify-between gap-4">
            <PsiLogo size="large" />
          </div>

          <div className="relative mt-10 pb-4 lg:my-auto lg:max-w-md lg:pb-0">
            <h1 className="text-[28px] leading-[1.3] font-extrabold tracking-[-.03em] sm:text-4xl">
              주행 영상과 페달 기록을<br />한눈에 확인하세요
            </h1>
          </div>
        </section>

        <section className="relative -mt-6 flex rounded-t-[28px] bg-white px-6 pt-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-10 lg:mt-0 lg:items-center lg:justify-center lg:rounded-none lg:p-14">
          <div className="mx-auto w-full max-w-[380px]">
            <h2 className="text-[26px] font-extrabold tracking-[-.03em] sm:text-[28px]">로그인</h2>

            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-bold text-ink">이메일</span>
                <input
                  type="email"
                  required
                  defaultValue={DRIVER_ACCOUNT.email}
                  autoComplete="email"
                  className="mt-2 h-12 w-full rounded-xl border border-[#d8e0ea] bg-white px-4 text-sm outline-none transition placeholder:text-[#a4adba] focus:border-brand focus:ring-4 focus:ring-brand/10"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-ink">비밀번호</span>
                <span className="relative mt-2 block">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    defaultValue="psidrive2026"
                    autoComplete="current-password"
                    className="h-12 w-full rounded-xl border border-[#d8e0ea] bg-white px-4 pr-16 text-sm outline-none transition placeholder:text-[#a4adba] focus:border-brand focus:ring-4 focus:ring-brand/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute inset-y-0 right-0 min-w-14 px-3 text-[11px] font-bold text-muted transition hover:text-ink"
                    aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                  >
                    {showPassword ? "숨기기" : "보기"}
                  </button>
                </span>
              </label>
              <div className="flex items-center justify-between gap-3 text-xs text-muted">
                <label className="flex min-h-8 cursor-pointer items-center gap-2">
                  <input type="checkbox" defaultChecked className="size-4 rounded accent-brand" />
                  로그인 유지
                </label>
                <span className="text-[11px] font-medium">{DRIVER_ACCOUNT.plate}</span>
              </div>
              <button
                type="submit"
                className="h-12 w-full rounded-xl bg-brand text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(36,108,226,.22)] transition hover:bg-brand-hover active:translate-y-px"
              >
                로그인
              </button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
