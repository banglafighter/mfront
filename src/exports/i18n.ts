import { getI18n, type TranslationOptions } from "mfront-runtime/i18n"

export { useI18n, type TranslationOptions } from "mfront-runtime/i18n"

export function _t(key: string, options?: TranslationOptions): string {
    return getI18n().t(key, options) as string
}

export function loadTranslation(language: string, translation: Record<string, string>): void {
    getI18n().addResourceBundle(language, "translation", translation, true, true)
}

export function changeLanguage(language: string): void {
    void getI18n().changeLanguage(language)
}

export function activeLanguage(): string {
    return getI18n().language
}
