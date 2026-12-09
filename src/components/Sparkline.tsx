interface Props {
  values: number[]
  label: string
  height?: number
}

/** Mini gráfico da altura do ponto acompanhado (quadril no agachamento, punho nos outros). */
export default function Sparkline({ values, label, height = 58 }: Props) {
  const width = 240
  const pad = 4
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 1)
  const span = max - min || 1
  const points = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2)
    const y = height - pad - ((v - min) / span) * (height - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })

  return (
    <div className="spark">
      <div className="spark-head">
        <span className="label">{label}</span>
        <span className="spark-now">{values.length ? values[values.length - 1].toFixed(2).replace('.', ',') : '—'}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <line x1={pad} y1={height * 0.35} x2={width - pad} y2={height * 0.35} className="spark-grid" />
        <line x1={pad} y1={height * 0.7} x2={width - pad} y2={height * 0.7} className="spark-grid" />
        {points.length > 1 && <polyline points={points.join(' ')} className="spark-line" />}
      </svg>
      <div className="spark-scale">
        <span>{max.toFixed(2).replace('.', ',')}</span>
        <span>{min.toFixed(2).replace('.', ',')}</span>
      </div>
    </div>
  )
}
