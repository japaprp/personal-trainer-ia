import { forwardRef } from 'react'
import type { SessionReport } from '../lib/report'
import { formatDate, formatTime } from '../lib/history'
import { scoreTone } from '../lib/report'

interface Props {
  report: SessionReport
}

function durationText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m} min ${s.toString().padStart(2, '0')} s` : `${s} s`
}

/** Medidor em SVG com cores inline, para a imagem sair igual sem depender do CSS. */
function DocDial({
  score,
  label,
  highlight,
}: {
  score: number
  label: string
  highlight: 'best' | 'worst' | null
}) {
  const r = 26
  const c = 2 * Math.PI * r
  const tone = scoreTone(score)
  const color = tone === 'good' ? '#5f7d1b' : tone === 'mid' ? '#b07c14' : '#b1442f'
  const dash = (Math.max(0, Math.min(100, score)) / 100) * c
  return (
    <div className="dial" style={{ color: '#15180f' }}>
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#e2ddcc" strokeWidth="5" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <div className="dial-center">
        <strong style={{ color: '#15180f' }}>{score}</strong>
      </div>
      <div className="dial-label" style={{ color: '#565b48' }}>
        {label}
      </div>
      {highlight && (
        <div
          className="dial-tag"
          style={{
            background: highlight === 'best' ? '#dfe9c4' : '#f0ddcf',
            color: highlight === 'best' ? '#3f5510' : '#7d3a22',
          }}
        >
          {highlight === 'best' ? 'melhor' : 'pior'}
        </div>
      )}
    </div>
  )
}

/**
 * Folha A4 (794 px de largura = 210 mm a 96 dpi) usada para gerar a imagem.
 * Este nó fica fora da tela, mas com layout real, porque html-to-image lê o DOM.
 * Não inclui botões nem dados de exemplo: só o relatório recebido.
 */
const ReportDocument = forwardRef<HTMLDivElement, Props>(function ReportDocument({ report }, ref) {
  const best = report.bestIndex
  const worst = report.worstIndex
  const showWorst = report.totalReps > 1 && worst !== best
  const symbol: Record<string, string> = { ok: '✓', warn: '~', error: '✕', pending: '·' }

  return (
    <div className="report-doc" ref={ref}>
      <header className="doc-head">
        <div>
          <p className="doc-brand">PERSONAL TRAINER IA</p>
          <p className="doc-kind">RELATÓRIO TÉCNICO · ANÁLISE DE MOVIMENTO NO APARELHO</p>
        </div>
        <div className="doc-meta">
          {formatDate(report.date)} · {formatTime(report.date)}
          <br />
          SESSÃO {report.id.split('-').pop()?.toUpperCase()}
        </div>
      </header>

      <section className="doc-hero">
        <div>
          <p className="doc-eyebrow">SESSÃO CONCLUÍDA</p>
          <h1>{report.exerciseName}</h1>
          <p className="doc-variant">
            Variante reconhecida: <strong>{report.variant}</strong>
          </p>
          <p className="doc-line">
            {report.totalReps} repetições · {durationText(report.durationS)} de sessão · velocidade média de pico{' '}
            {report.avgSpeed.toFixed(2).replace('.', ',')} m/s
          </p>
        </div>
        <div className="doc-avg">
          <span>NOTA MÉDIA</span>
          <strong>{report.average}</strong>
          <small>/100</small>
        </div>
      </section>

      <section className="report-dials doc-dials" aria-label="Nota por repetição">
        {report.reps.map((rep, i) => (
          <DocDial
            key={rep.index}
            score={rep.score}
            label={`REP ${i + 1}`}
            highlight={i === best ? 'best' : showWorst && i === worst ? 'worst' : null}
          />
        ))}
      </section>

      <section className="report-summary doc-summary">
        <div>
          <span>Reps analisadas</span>
          <strong>{report.totalReps}</strong>
        </div>
        <div>
          <span>Nota média</span>
          <strong>
            {report.average}
            <small>/100</small>
          </strong>
        </div>
        <div>
          <span>Melhor rep</span>
          <strong>
            {report.reps[best]?.score ?? '—'}
            <small> · rep {best + 1}</small>
          </strong>
        </div>
        <div>
          <span>Pior rep</span>
          <strong>
            {report.reps[worst]?.score ?? '—'}
            <small> · rep {worst + 1}</small>
          </strong>
        </div>
        <div>
          <span>Erros por rep</span>
          <strong>{report.errorRate.toFixed(1).replace('.', ',')}</strong>
        </div>
        <div>
          <span>Velocidade média</span>
          <strong>
            {report.avgSpeed.toFixed(2).replace('.', ',')}
            <small> m/s</small>
          </strong>
        </div>
      </section>

      <div className="report-fault doc-fault">
        <span className="report-fault-label">PONTO MAIS REPETIDO</span>
        <span className="report-fault-value">
          {report.topFaultLabel
            ? `${report.topFaultLabel} — em ${report.topFaultCount} de ${report.totalReps} reps`
            : 'Nenhum erro medido nesta série'}
        </span>
      </div>

      <blockquote className="report-verdict doc-verdict">{report.verdict}</blockquote>

      <section className="report-section">
        <div className="report-section-head">
          <h2>O que cada repetição mostrou</h2>
          <span className="report-section-note">✓ ok · ~ no limite · ✕ erro</span>
        </div>
        <table className="report-table">
          <thead>
            <tr>
              <th scope="col">Verificação</th>
              {report.reps.map((rep, i) => (
                <th key={rep.index} scope="col" className="num">
                  Rep {i + 1}
                </th>
              ))}
              <th scope="col">Conclusão</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.label}</th>
                {row.values.map((status, i) => (
                  <td key={`${row.id}-${i}`} className={`cell-status ${status}`}>
                    {symbol[status] ?? '·'}
                  </td>
                ))}
                <td className={row.conclusion.startsWith('Consistente') ? 'ok-text' : ''}>{row.conclusion}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="report-caption">
          Cada símbolo vem de uma repetição medida no vídeo. A conclusão resume as {report.totalReps} reps.
        </p>
      </section>

      <section className="report-section">
        <div className="report-section-head">
          <h2>O que funcionou</h2>
          <span className="report-section-note">critérios vencidos</span>
        </div>
        {report.worked.length > 0 ? (
          <table className="report-table worked">
            <thead>
              <tr>
                <th scope="col">Elemento</th>
                <th scope="col">Resultado</th>
                <th scope="col">Referência</th>
              </tr>
            </thead>
            <tbody>
              {report.worked.map((item) => (
                <tr key={item.element}>
                  <th scope="row">{item.element}</th>
                  <td>{item.result}</td>
                  <td className="reference">{item.reference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="report-empty">
            Nenhum critério passou em 70% das repetições. Use os três pontos abaixo como prioridade.
          </p>
        )}
      </section>

      <section className="report-section next">
        <h2>Próxima sessão: 3 pontos</h2>
        <ol className="next-list">
          {report.recommendations.map((rec, i) => (
            <li key={i}>
              <span className="next-index">0{i + 1}</span>
              <p>{rec}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="doc-foot">
        <p>
          <strong>Este app não substitui um profissional.</strong> O relatório vem de uma câmera 2D e de faixas
          de referência de treino, não de um diagnóstico. Não é conselho médico. Pare se sentir dor e procure um
          educador físico, fisioterapeuta ou médico.
        </p>
        <p className="doc-foot-meta">
          Processado no aparelho · nenhum vídeo foi enviado · {formatDate(report.date)} ·{' '}
          {formatTime(report.date)}
        </p>
      </footer>
    </div>
  )
})

export default ReportDocument
