"use client";

import { useEffect } from "react";
import { readCityGoLocale, type CityGoLocale } from "../lib/locale";

function applyLocale(locale: CityGoLocale) {
  const isArabic = locale === "ar";
  document.documentElement.lang = locale;
  document.documentElement.dir = isArabic ? "rtl" : "ltr";
}

export default function LocaleDocumentSync() {
  useEffect(() => {
    const sync = () => applyLocale(readCityGoLocale());
    sync();
    window.addEventListener("citygo:locale-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("citygo:locale-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return null;
}
