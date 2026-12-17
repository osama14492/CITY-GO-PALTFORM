"use client";

import { useEffect, useState } from "react";
import { CITY_GO_LOCALES, readCityGoLocale, saveCityGoLocale, type CityGoLocale } from "../lib/locale";

const labels: Record<CityGoLocale, string> = {
  ar: "العربية", en: "English", fr: "Français", de: "Deutsch", ru: "Русский",
  es: "Español", tr: "Türkçe", zh: "中文", hi: "हिन्दी", ur: "اردو",
};

export default function LanguageSwitcher() {
  const [locale, setLocale] = useState<CityGoLocale>("ar");

  useEffect(() => {
    const sync = () => setLocale(readCityGoLocale());
    sync();
    window.addEventListener("citygo:locale-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("citygo:locale-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return (
    <label className="citygo-global-language" aria-label="Choose language">
      <span aria-hidden="true">文</span>
      <select
        value={locale}
        onChange={(event) => {
          const next = event.target.value as CityGoLocale;
          if (CITY_GO_LOCALES.includes(next)) saveCityGoLocale(next);
        }}
      >
        {CITY_GO_LOCALES.map((code) => <option value={code} key={code}>{labels[code]}</option>)}
      </select>
    </label>
  );
}
