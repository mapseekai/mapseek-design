import i18n from "i18next"
import detector from "i18next-browser-languagedetector"
import resourcesToBackend from "i18next-resources-to-backend"
import * as reactI18next from "react-i18next"

export const supportedLanguages = {
  de: "Deutsch",
  en: "English",
  fr: "Français",
  he: "עברית",
  it: "Italiano",
  ja: "日本語",
  ko: "한국어",
  zh: "简体中文",
} as const

const locales = import.meta.glob("./locales/*.json")

i18n
  .use(detector) // detect user language from browser settings
  .use(
    resourcesToBackend((lang: string, _ns: string) => {
      if (lang === "en") {
        // English is the default language, so we don't need to load any resources for it.
        return {}
      }
      return locales[`./locales/${lang}.json`]()
    }),
  )
if (Object.prototype.hasOwnProperty.call(reactI18next, "initReactI18next") && reactI18next.initReactI18next) {
  i18n.use(reactI18next.initReactI18next) // required to initialize react-i18next
}
i18n.init({
    supportedLngs: Object.keys(supportedLanguages),
    load: "languageOnly",
    keySeparator: false, // we do not use keys in form messages.welcome
    nsSeparator: false,
    interpolation: {
      escapeValue: false, // React already escapes for us
    },
    saveMissing: true, // this needs to be set for missingKeyHandler to work
    fallbackLng: "en", // we set the fallback to false so we can get the correct language in the missingKeyHandler
    missingKeyHandler: (lngs, _ns, key) => {
      if (lngs[0] === "en") {
        return
      }
      console.warn(`Missing translation for "${key}" in "${lngs.join(", ")}"`)
    },
  })

export function normalizeWorkbenchLocale(locale: string): keyof typeof supportedLanguages {
  const primary = locale.trim().toLowerCase().split(/[-_]/)[0]
  if (primary in supportedLanguages) {
    return primary as keyof typeof supportedLanguages
  }
  return "en"
}

export async function setWorkbenchLocale(locale: string): Promise<void> {
  const target = normalizeWorkbenchLocale(locale)
  if (i18n.resolvedLanguage === target) return
  await i18n.changeLanguage(target)
}

export default i18n
