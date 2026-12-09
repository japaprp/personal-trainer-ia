/**
 * Avisos por voz com a Web Speech API. Sem gravação e sem áudio no servidor.
 * O motor limita os avisos a 1 a cada 1,5 s; aqui só cuidamos de voz e mudo.
 */
export class VoiceCoach {
  private voice: SpeechSynthesisVoice | null = null
  private muted = false

  constructor() {
    if (!this.supported) return
    const pick = () => {
      const voices = window.speechSynthesis.getVoices()
      this.voice =
        voices.find((v) => v.lang === 'pt-BR' && /female|maria|luciana|google/i.test(v.name)) ??
        voices.find((v) => v.lang === 'pt-BR') ??
        voices.find((v) => v.lang.startsWith('pt')) ??
        null
    }
    pick()
    window.speechSynthesis.addEventListener?.('voiceschanged', pick)
  }

  get supported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (muted && this.supported) window.speechSynthesis.cancel()
  }

  isMuted(): boolean {
    return this.muted
  }

  speak(text: string): void {
    if (this.muted || !this.supported || !text) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'pt-BR'
      utter.rate = 1.05
      utter.pitch = 1
      utter.volume = 1
      if (this.voice) utter.voice = this.voice
      window.speechSynthesis.speak(utter)
    } catch {
      // Sem voz: a mensagem escrita continua na tela.
    }
  }

  stop(): void {
    if (this.supported) window.speechSynthesis.cancel()
  }
}
