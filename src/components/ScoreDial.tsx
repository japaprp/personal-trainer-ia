interface Props {
  score: number
  label: string
  tone?: 'good' | 'mid' | 'bad'
  highlight?: 'best' | 'worst' | null
}

export default function ScoreDial({ score, label, tone = 'good', highlight = null }: Props) {
  const r = 26
  const c = 2 * Math.PI * r
  const value = Math.max(0, Math.min(100, score))
  const dash = (value / 100) * c
  return (
    <div className={`dial ${tone} ${highlight ? `is-${highlight}` : ''}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} className="dial-track" />
        <circle
          cx="32"
          cy="32"
          r={r}
          className="dial-value"
          strokeDasharray={`${dash} ${c - dash}`}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <div className="dial-center">
        <strong>{score}</strong>
      </div>
      <div className="dial-label">{label}</div>
      {highlight && <div className="dial-tag">{highlight === 'best' ? 'melhor' : 'pior'}</div>}
    </div>
  )
}
