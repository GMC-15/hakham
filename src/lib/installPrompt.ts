/**
 * Detección del contexto de instalación en iOS.
 *
 * iOS no tiene prompt automático de instalación (como Android): hay que usar
 * Compartir → «Añadir a pantalla de inicio», y solo desde **Safari**.
 * Desde navegadores dentro de otras apps (webviews) o Chrome/Firefox en iOS
 * esa opción no existe o crea un atajo inútil: hay que guiar al usuario a Safari.
 */
export type InstallVariant = 'safari' | 'in-app' | 'other-ios'

const IN_APP_TOKENS = [
  'FBAN',
  'FBAV',
  'Instagram',
  'WhatsApp',
  'MicroMessenger',
  'musical_ly',
  'TikTok',
  'Line/',
  'Telegram',
]

const OTHER_IOS_BROWSERS = /CriOS|FxiOS|EdgiOS|OPiOS/

export function detectInstallVariant(
  ua: string,
  platform: string,
  maxTouchPoints: number,
): InstallVariant | null {
  const isIOSDevice =
    /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1)
  if (!isIOSDevice) return null

  if (IN_APP_TOKENS.some((token) => ua.includes(token))) return 'in-app'
  if (OTHER_IOS_BROWSERS.test(ua)) return 'other-ios'
  if (/Safari\//.test(ua)) return 'safari'
  // WebView de iOS sin token reconocible (sin Safari/ en el UA): tampoco puede instalar.
  return 'other-ios'
}
