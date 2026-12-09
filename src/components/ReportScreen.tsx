import { useEffect, useRef, useState } from 'react'
import type { CheckStatus } from '../engine/types'
import { formatDate, formatTime } from '../lib/history'
import { scoreTone, statusLabel, type SessionReport } from '../lib/report'
import type { ExportFormat } from '../lib/exportReport'
import ScoreDial from './ScoreDial'
import ReportDocument from './ReportDocument'

interface Props {
  report: SessionReport
  onClose: () => void
  onRepeat: () => void
}

const STATUS_SYMBOL: Record<CheckStatus, string> = {
  ok: '✓',
  warn: '~',
  error: '✕',
  pending: '·',
}

function durationText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m} min ${s.toString().padStart(2, '0')} s` : `${s} s`
}

export default function ReportScreen({ report, onClose, onRepeat }: Props) {
  const best = report.bestIndex
  const worst = report.worstIndex
  const showWorst = report.totalReps > 1 && worst !== best

  const docRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const feedbackTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current)
    }
  }, [])

  const showFeedback = (next: { kind: 'ok' | 'error'; text: string }) => {
    setFeedback(next)
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current)
    if (next.kind === 'ok') {
      feedbackTimer.current = window.setTimeout(() => setFeedback(null), 9000)
    }
  }

  const handleExport = async (format: ExportFormat) => {
    if (!docRef.current || busy) return
    setBusy(format)
    setFeedback(null)
    try {
      // Carrega jsPDF/html-to-image só na hora de baixar, para o app abrir leve no celular.
      const { exportReport } = await import('../lib/exportReport')
      const filename = await exportReport(format, report, docRef.current)
      setMenuOpen(false)
      showFeedback({
        kind: 'ok',
        text: `Arquivo gerado: ${filename}. Abra a pasta Downloads do celular para ver.`,
      })
    } catch (err) {
      showFeedback({
        kind: 'error',
        text:
          err instanceof Error && err.message
            ? err.message
            : 'Não foi possível baixar o arquivo. Tente de novo ou escolha a outra opção de download.',
      })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="report">
      <div className="report-sheet">
        <header className="report-head">
          <div>
            <p className="report-brand">
              PERSONAL TRAINER IA <span>/ RELATÓRIO TÉCNICO</span>
            </p>
            <p className="report-id">
              SESSÃO {report.id.split('-').pop()?.toUpperCase()} · {formatDate(report.date)} · {formatTime(report.date)}
            </p>
          </div>
          <div className="report-seal">
            <span>ANÁLISE</span>
            <strong>NO APARELHO</strong>
          </div>
        </header>

        <section className="report-hero">
          <div>
            <p className="report-eyebrow">SESSÃO CONCLUÍDA</p>
            <h1>{report.exerciseName}</h1>
            <p className="report-variant">
              Variante reconhecida: <strong>{report.variant}</strong>
            </p>
            <p className="report-duration">{report.totalReps} repetições · {durationText(report.durationS)} de sessão</p>
          </div>
          <div className="report-avg">
            <span>NOTA MÉDIA</span>
            <strong>{report.average}</strong>
            <small>/100</small>
          </div>
        </section>

        <section className="report-dials" aria-label="Nota por repetição">
          {report.reps.map((rep, i) => (
            <ScoreDial
              key={rep.index}
              score={rep.score}
              label={`REP ${i + 1}`}
              tone={scoreTone(rep.score)}
              highlight={i === best ? 'best' : showWorst && i === worst ? 'worst' : null}
            />
          ))}
        </section>

        <section className="report-summary">
          <div>
            <span>Reps analisadas</span>
            <strong>{report.totalReps}</strong>
          </div>
          <div>
            <span>Nota média</span>
            <strong>{report.average}<small>/100</small></strong>
          </div>
          <div>
            <span>Melhor rep</span>
            <strong>{report.reps[best]?.score ?? '—'}<small> · rep {best + 1}</small></strong>
          </div>
          <div>
            <span>Pior rep</span>
            <strong>{report.reps[worst]?.score ?? '—'}<small> · rep {worst + 1}</small></strong>
          </div>
          <div>
            <span>Erros por rep</span>
            <strong>{report.errorRate.toFixed(1).replace('.', ',')}</strong>
          </div>
          <div>
            <span>Velocidade média</span>
            <strong>{report.avgSpeed.toFixed(2).replace('.', ',')}<small> m/s</small></strong>
          </div>
        </section>

        <div className="report-fault">
          <span className="report-fault-label">PONTO MAIS REPETIDO</span>
          <span className="report-fault-value">
            {report.topFaultLabel
              ? `${report.topFaultLabel} — em ${report.topFaultCount} de ${report.totalReps} reps`
              : 'Nenhum erro medido nesta série'}
          </span>
        </div>

        <blockquote className="report-verdict">{report.verdict}</blockquote>

        <section className="report-section">
          <div className="report-section-head">
            <h2>O que cada repetição mostrou</h2>
            <span className="report-section-note">✓ ok · ~ no limite · ✕ erro</span>
          </div>
          <div className="table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  <th scope="col">Verificação</th>
                  {report.reps.map((rep, i) => (
                    <th key={rep.index} scope="col" className="num">Rep {i + 1}</th>
                  ))}
                  <th scope="col">Conclusão</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    {row.values.map((status, i) => (
                      <td key={`${row.id}-${i}`} className={`cell-status ${status}`} title={statusLabel(status)}>
                        {STATUS_SYMBOL[status]}
                      </td>
                    ))}
                    <td className={row.conclusion.startsWith('Consistente') ? 'ok-text' : ''}>{row.conclusion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
            <div className="table-wrap">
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
            </div>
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

        <footer className="report-foot">
          <p>
            <strong>Este app não substitui um profissional.</strong> O relatório vem de uma câmera 2D e de
            faixas de referência de treino, não de um diagnóstico. Não é conselho médico. Pare se sentir dor
            e procure um educador físico, fisioterapeuta ou médico.
          </p>
          <p className="report-foot-meta">
            Processado no aparelho · nenhum vídeo enviado · {formatDate(report.date)} {formatTime(report.date)}
          </p>
        </footer>
      </div>

      <div className="report-actions">
        {feedback && (
          <p className={`download-feedback ${feedback.kind}`} role="status">
            {feedback.text}
          </p>
        )}
        {menuOpen && (
          <div className="download-menu" role="menu" aria-label="Baixar relatório">
            <span className="label">ESCOLHA O FORMATO</span>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleExport('png')}
              disabled={busy !== null}
            >
              <strong>{busy === 'png' ? 'Gerando imagem...' : 'Imagem (PNG)'}</strong>
              <small>Foto da folha A4 · boa para compartilhar</small>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleExport('pdf')}
              disabled={busy !== null}
            >
              <strong>{busy === 'pdf' ? 'Gerando PDF...' : 'PDF'}</strong>
              <small>Documento A4 com as tabelas</small>
            </button>
            <button type="button" className="download-cancel" onClick={() => setMenuOpen(false)}>
              Cancelar
            </button>
            <p className="download-note">
              Gerado no próprio celular, sem internet. O arquivo vai para a pasta Downloads do Android.
            </p>
          </div>
        )}
        <button
          type="button"
          className="btn-download"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          disabled={busy !== null}
        >
          <span>{busy ? 'Gerando arquivo...' : 'Baixar relatório'}</span>
          <span className="download-hint">{busy ? 'aguarde' : 'PNG · PDF'}</span>
        </button>
        <div className="actions-row">
          <button type="button" className="btn-primary" onClick={onRepeat}>
            Repetir este exercício
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Voltar ao início
          </button>
        </div>
      </div>

      <div className="report-doc-stage" aria-hidden="true">
        <ReportDocument report={report} ref={docRef} />
      </div>
    </div>
  )
}
