"use client";

import { useEffect } from "react";
import { readCityGoLocale, type CityGoLocale } from "../lib/locale";
import { translateArabicUiText } from "../lib/ui-translation";

type TextState = { source: string; rendered: string };
type AttributeState = { source: string; rendered: string };
const textStates = new WeakMap<Text, TextState>();
const attributeStates = new WeakMap<Element, Map<string, AttributeState>>();
const TRANSLATABLE_ATTRIBUTES = ["placeholder", "title", "aria-label"];

function applyLocale(locale: CityGoLocale) {
  const isRtl = locale === "ar" || locale === "ur";
  document.documentElement.lang = locale;
  document.documentElement.dir = isRtl ? "rtl" : "ltr";
  document.body.dir = isRtl ? "rtl" : "ltr";
}

function translateTextNode(node: Text, locale: CityGoLocale) {
  const current = node.nodeValue ?? "";
  const previous = textStates.get(node);
  const source = previous && current === previous.rendered ? previous.source : current;
  const rendered = translateArabicUiText(source, locale);
  textStates.set(node, { source, rendered });
  if (current !== rendered) node.nodeValue = rendered;
}

function translateElementAttributes(element: Element, locale: CityGoLocale) {
  let states = attributeStates.get(element);
  if (!states) {
    states = new Map<string, AttributeState>();
    attributeStates.set(element, states);
  }
  const isRtl = locale === "ar" || locale === "ur";
  if (element.hasAttribute("dir")) {
    const nextDirection = isRtl ? "rtl" : "ltr";
    if (element.getAttribute("dir") !== nextDirection) element.setAttribute("dir", nextDirection);
  }
  for (const name of TRANSLATABLE_ATTRIBUTES) {
    const current = element.getAttribute(name);
    if (current === null) continue;
    const previous = states.get(name);
    const source = previous && current === previous.rendered ? previous.source : current;
    const rendered = translateArabicUiText(source, locale);
    states.set(name, { source, rendered });
    if (current !== rendered) element.setAttribute(name, rendered);
  }
}

function translateSubtree(root: Node, locale: CityGoLocale) {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text, locale);
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) translateElementAttributes(root as Element, locale);
  root.childNodes.forEach((child) => translateSubtree(child, locale));
}

export default function LocaleDocumentSync() {
  useEffect(() => {
    let locale = readCityGoLocale();
    const sync = () => {
      locale = readCityGoLocale();
      applyLocale(locale);
      translateSubtree(document.body, locale);
    };
    sync();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData" && record.target.nodeType === Node.TEXT_NODE) {
          translateTextNode(record.target as Text, locale);
        } else if (record.type === "attributes" && record.target instanceof Element) {
          translateElementAttributes(record.target, locale);
        } else {
          record.addedNodes.forEach((node) => translateSubtree(node, locale));
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRIBUTES, "dir"],
    });
    window.addEventListener("citygo:locale-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("citygo:locale-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return null;
}
