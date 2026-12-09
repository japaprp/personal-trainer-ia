import type { SessionReport } from './report'

const KEY = 'personal-trainer-ia:historico:v1'
const MAX = 40

export function loadHistory(): SessionReport[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is SessionReport => {
      return (
        typeof item === 'object' &&
        item !== null &&
        'id' in item &&
        'date' in item &&
        'exercise' in item &&
        Array.isArray((item as SessionReport).reps)
      )
    })
  } catch {
    return []
  }
}

export function saveSession(report: SessionReport): void {
  try {
    const list = [report, ...loadHistory().filter((s) => s.id !== report.id)].slice(0, MAX)
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Armazenamento cheio ou bloqueado: o treino continua válido na tela.
  }
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // sem acesso ao armazenamento
  }
}

export function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}
