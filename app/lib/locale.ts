export const CITY_GO_LOCALE_KEY = "citygo-language";
export const CITY_GO_LOCALES = ["ar", "en", "fr", "de", "ru", "es", "tr", "zh", "hi", "ur"] as const;
export type CityGoLocale = (typeof CITY_GO_LOCALES)[number];
export function readCityGoLocale(): CityGoLocale {
  if (typeof window === "undefined") return "ar";
  const saved = window.localStorage.getItem(CITY_GO_LOCALE_KEY);
  return CITY_GO_LOCALES.includes(saved as CityGoLocale) ? saved as CityGoLocale : "ar";
}
export function saveCityGoLocale(locale: CityGoLocale): void {
  if (typeof window !== "undefined") {\n    window.localStorage.setItem(CITY_GO_LOCALE_KEY, locale);\n    window.dispatchEvent(new Event("citygo:locale-change"));\n  }
}
