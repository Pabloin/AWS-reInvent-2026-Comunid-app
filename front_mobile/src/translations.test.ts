import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLanguage, t, type Language } from "./translations";
import { countryName } from "./country-passport";
import { LanguageSelector } from "./LanguageSelector";
import { AuthScreen } from "./AuthScreen";
import es from "./locales/es.json";
import en from "./locales/en.json";
import pt from "./locales/pt.json";

beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => entries.set(key, value) });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", { documentElement: { lang: "" }, querySelector: () => null });
  setLanguage("es");
});
afterEach(() => { setLanguage("es"); vi.unstubAllGlobals(); });

it("keeps every translation and interpolation parameter available in all three languages", () => {
  for (const catalog of [en, pt]) {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(es).sort());
    for (const key of Object.keys(es) as Array<keyof typeof es>) {
      expect(catalog[key].trim()).not.toBe("");
      expect(catalog[key].match(/\{\w+\}/g) || []).toEqual(es[key].match(/\{\w+\}/g) || []);
    }
  }
});

it("persists language, translates existing notices and preserves interpolated participant data", () => {
  const notice = t("Perfil actualizado.");
  setLanguage("en");
  expect(localStorage.getItem("comunid:language")).toBe("en");
  expect(document.documentElement.lang).toBe("en");
  expect(t(notice)).toBe("Profile updated.");
  expect(t("Perfil de {name}", { name: "José {email}" })).toBe("Profile of José {email}");
  expect(countryName("US")).toBe("United States");
  setLanguage("pt");
  expect(document.documentElement.lang).toBe("pt-BR");
  expect(t("Profile updated.")).toBe("Perfil atualizado.");
  expect(countryName("US")).toBe("Estados Unidos");
});

it.each([
  ["es", "Iniciar sesión", "Correo electrónico"],
  ["en", "Sign in", "Email address"],
  ["pt", "Entrar", "E-mail"],
] as const)("renders authentication and the selected language in %s", (language: Language, button, email) => {
  setLanguage(language);
  const auth = renderToStaticMarkup(createElement(AuthScreen, { brand: "Comunid", initialMode: "login", onAuthenticated() {}, onBack() {} }));
  expect(auth).toContain(button);
  expect(auth).toContain(email);
  const selector = renderToStaticMarkup(createElement(LanguageSelector));
  expect(selector).toContain(`lang="${language}" aria-label=`);
  expect(selector.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(selector).toContain(`aria-pressed="true">${language.toUpperCase()}`);
});

it("keeps the selector working when browser storage is unavailable", () => {
  vi.stubGlobal("localStorage", { setItem() { throw new Error("blocked"); } });
  expect(() => setLanguage("pt")).not.toThrow();
  expect(t("Mi perfil")).toBe("Meu perfil");
});
