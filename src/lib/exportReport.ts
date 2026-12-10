/**
 * Download do relatório no próprio aparelho.
 *
 * - PNG: html-to-image rasteriza o nó A4 (ReportDocument) com o canvas do navegador.
 * - PDF: jsPDF + jspdf-autotable montam uma folha A4 em vetor, com quebra de página
 *   nas tabelas, para nada sair cortado.
 *
 * As duas bibliotecas vão no bundle; nenhuma rede é usada depois do carregamento.
 */
import { toBlob } from 'html-to-image'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { SessionReport } from './report'

export type ExportFormat = 'png' | 'pdf'

const EXERCISE_SLUG: Record<string, string> = {
  squat: 'agachamento',
  deadlift: 'levantamento-terra',
  pushpress: 'push-press',
  curl: 'rosca-biceps',
  lateralraise: 'elevacao-lateral',
  dumbbellpress: 'desenvolvimento-halteres',
  hammercurl: 'rosca-martelo',
  frontraise: 'elevacao-frontal',
  uprightrow: 'remada-alta',
  overheadtriceps: 'triceps-acima-cabeca',
  militarypress: 'desenvolvimento-militar',
  lunge: 'afundo',
  kettlebellswing: 'balanco-kettlebell',
}

const FALLBACK_MESSAGE =
  'Não foi possível baixar o arquivo neste navegador. Toque e segure a imagem gerada para salvar, ou use o menu ⋮ do Chrome > Downloads. Se o PDF falhar, tente a opção Imagem (PNG).'

export function downloadFileName(report: SessionReport, ext: ExportFormat): string {
  const d = new Date(report.date)
  const valid = !Number.isNaN(d.getTime())
  const day = valid ? d : new Date()
  const yyyy = day.getFullYear()
  const mm = String(day.getMonth() + 1).padStart(2, '0')
  const dd = String(day.getDate()).padStart(2, '0')
  return `relatorio-${EXERCISE_SLUG[report.exercise] ?? 'treino'}-${yyyy}-${mm}-${dd}.${ext}`
}

function downloadBlob(blob: Blob, filename: string): void {
  if (typeof URL.createObjectURL !== 'function') throw new Error(FALLBACK_MESSAGE)
  const anchor = document.createElement('a')
  const supported = 'download' in anchor
  const url = URL.createObjectURL(blob)
  if (!supported) {
    URL.revokeObjectURL(url)
    throw new Error(FALLBACK_MESSAGE)
  }
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 15000)
}

/** Gera a imagem PNG da folha A4 do relatório. */
async function exportPng(node: HTMLElement, report: SessionReport): Promise<string> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {
      // segue com as fontes disponíveis
    }
  }
  let blob: Blob | null = null
  try {
    blob = await toBlob(node, {
      pixelRatio: 2,
      backgroundColor: '#fbf8ee',
      skipFonts: true,
      cacheBust: false,
      width: 794,
      height: node.scrollHeight,
    })
  } catch {
    throw new Error(
      'Não foi possível gerar a imagem neste navegador. Feche outras abas, tente de novo ou use a opção PDF.',
    )
  }
  if (!blob) {
    throw new Error('A imagem saiu vazia. Tente de novo ou use a opção PDF.')
  }
  const filename = downloadFileName(report, 'png')
  downloadBlob(blob, filename)
  return filename
}

const INK: [number, number, number] = [21, 24, 15]
const MUTED: [number, number, number] = [108, 113, 96]
const LINE: [number, number, number] = [217, 212, 194]
const GREEN: [number, number, number] = [95, 125, 27]
const RED: [number, number, number] = [171, 63, 43]
const AMBER: [number, number, number] = [176, 124, 20]

/**
 * As fontes padrão do PDF usam WinAnsi: "≥" e "≤" viram espaçamento estranho.
 * Troca por equivalentes ASCII antes de desenhar.
 */
function pdfText(text: string): string {
  return text
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/→/g, '->')
}

function thickness(score: number): [number, number, number] {
  if (score >= 85) return GREEN
  if (score >= 70) return AMBER
  return RED
}

function durationText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`
}

/** PDF vetorial, A4 retrato, com cabeçalho repetido e tabelas que quebram página. */
async function exportPdf(report: SessionReport): Promise<string> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const M = 12
  const R = 198
  const PAGE_H = 297

  doc.setProperties({
    title: `Relatório técnico — ${report.exerciseName}`,
    subject: 'Relatório de treino gerado no aparelho',
    author: 'Personal Trainer IA',
    creator: 'Personal Trainer IA',
  })

  const drawMiniHeader = () => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(...MUTED)
    doc.text('PERSONAL TRAINER IA', M, 11)
    doc.setFont('helvetica', 'normal')
    doc.text('RELATÓRIO TÉCNICO', R, 11, { align: 'right' })
    doc.setDrawColor(...INK)
    doc.setLineWidth(0.3)
    doc.line(M, 14, R, 14)
    doc.setDrawColor(200, 242, 79)
    doc.setLineWidth(1.1)
    doc.line(M, 14, 34, 14)
  }

  const newPage = () => {
    doc.addPage()
    drawMiniHeader()
    return 24
  }

  const ensureSpace = (y: number, needed: number): number => {
    if (y + needed > PAGE_H - 18) return newPage()
    return y
  }

  const sectionTitle = (title: string, y: number): number => {
    y = ensureSpace(y, 16)
    doc.setFont('times', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...INK)
    doc.text(title, M, y)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.25)
    doc.line(M, y + 2, R, y + 2)
    return y + 7
  }

  const paragraph = (
    text: string,
    y: number,
    options: { size?: number; color?: [number, number, number]; width?: number; lineHeight?: number } = {},
  ): number => {
    const size = options.size ?? 8
    const lineHeight = options.lineHeight ?? 3.9
    const width = options.width ?? R - M
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(size)
    doc.setTextColor(...(options.color ?? INK))
    const lines = doc.splitTextToSize(text, width) as string[]
    lines.forEach((line) => {
      y = ensureSpace(y, lineHeight + 2)
      doc.text(line, M, y)
      y += lineHeight
    })
    return y
  }

  // ---- capa / cabeçalho da primeira página ----
  drawMiniHeader()
  let y = 24
  doc.setFont('times', 'bold')
  doc.setFontSize(21)
  doc.setTextColor(...INK)
  doc.text(pdfText(report.exerciseName), M, y + 4)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(5.8)
  doc.setTextColor(...MUTED)
  doc.text('NOTA MÉDIA', R, y - 1, { align: 'right' })
  doc.setFont('times', 'bold')
  doc.setFontSize(25)
  doc.setTextColor(38, 57, 12)
  doc.text(String(report.average), R, y + 7, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.8)
  doc.setTextColor(...MUTED)
  doc.text('/100', R, y + 11, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...MUTED)
  doc.text(pdfText(`Variante reconhecida: ${report.variant}`), M, y + 10)
  doc.text(
    `${report.totalReps} repetições · ${durationText(report.durationS)} de sessão · ${new Date(
      report.date,
    ).toLocaleDateString('pt-BR')}`,
    M,
    y + 14.5,
  )
  y += 20

  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.3)
  doc.line(M, y, R, y)

  // ---- medidores das repetições ----
  const dialR = 6.8
  const dialY = y + 12
  report.reps.forEach((rep, i) => {
    const cx = M + dialR + i * 19.5
    doc.setDrawColor(226, 221, 204)
    doc.setLineWidth(0.8)
    doc.circle(cx, dialY, dialR, 'S')
    const segments = Math.max(1, Math.round((Math.max(0, Math.min(100, rep.score)) / 100) * 44))
    doc.setDrawColor(...thickness(rep.score))
    doc.setLineWidth(1)
    let prevX = cx
    let prevY = dialY - dialR
    for (let s = 1; s <= segments; s++) {
      const angle = -Math.PI / 2 + (s / 44) * Math.PI * 2
      const px = cx + Math.cos(angle) * dialR
      const py = dialY + Math.sin(angle) * dialR
      doc.line(prevX, prevY, px, py)
      prevX = px
      prevY = py
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(...INK)
    doc.text(String(rep.score), cx, dialY + 1.2, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.4)
    doc.setTextColor(...MUTED)
    doc.text(`REP ${i + 1}`, cx, dialY + dialR + 3.8, { align: 'center' })
    if (i === report.bestIndex || (report.totalReps > 1 && i === report.worstIndex && i !== report.bestIndex)) {
      doc.setFontSize(4.6)
      doc.setTextColor(...(i === report.bestIndex ? GREEN : RED))
      doc.text(i === report.bestIndex ? 'MELHOR' : 'PIOR', cx, dialY + dialR + 6.6, { align: 'center' })
    }
  })
  y = dialY + dialR + 10

  // ---- resumo ----
  const summary = [
    ['Reps analisadas', String(report.totalReps)],
    ['Nota média', `${report.average}/100`],
    ['Melhor rep', `${report.reps[report.bestIndex]?.score ?? '—'} · rep ${report.bestIndex + 1}`],
    ['Pior rep', `${report.reps[report.worstIndex]?.score ?? '—'} · rep ${report.worstIndex + 1}`],
    ['Erros por rep', report.errorRate.toFixed(1).replace('.', ',')],
    ['Velocidade média', `${report.avgSpeed.toFixed(2).replace('.', ',')} m/s`],
  ]
  const colWidth = (R - M) / 3
  summary.forEach(([label, value], i) => {
    const col = i % 3
    const row = Math.floor(i / 3)
    const x = M + col * colWidth
    const baseY = y + row * 14
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(x, baseY, x + colWidth - 4, baseY)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.4)
    doc.setTextColor(...MUTED)
    doc.text(label.toUpperCase(), x, baseY + 4)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(...INK)
    doc.text(value, x, baseY + 9.5)
  })
  y += 28

  // ---- ponto mais repetido ----
  const faultText = pdfText(
    report.topFaultLabel
      ? `${report.topFaultLabel} — em ${report.topFaultCount} de ${report.totalReps} reps`
      : 'Nenhum erro medido nesta série',
  )
  y = ensureSpace(y, 12)
  doc.setFillColor(23, 27, 16)
  doc.rect(M, y, R - M, 9, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(5.2)
  doc.setTextColor(167, 178, 149)
  doc.text('PONTO MAIS REPETIDO', M + 3, y + 5.6)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(240, 242, 226)
  doc.text(faultText, M + 45, y + 5.6)
  y += 13

  // ---- veredito ----
  const verdictLines = doc.splitTextToSize(pdfText(report.verdict), R - M - 6) as string[]
  const verdictH = verdictLines.length * 4 + 6
  y = ensureSpace(y, verdictH + 4)
  doc.setFillColor(237, 240, 221)
  doc.rect(M, y, R - M, verdictH, 'F')
  doc.setDrawColor(95, 125, 27)
  doc.setLineWidth(1)
  doc.line(M, y, M, y + verdictH)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(42, 47, 30)
  verdictLines.forEach((line, i) => doc.text(line, M + 4, y + 5 + i * 4))
  y += verdictH + 8

  // ---- tabela 1 ----
  y = sectionTitle('O que cada repetição mostrou', y)
  const statusText: Record<string, string> = { ok: 'OK', warn: 'LIM', error: 'ERRO', pending: '—' }
  const head1 = ['Verificação', ...report.reps.map((_, i) => `Rep ${i + 1}`), 'Conclusão']
  const body1 = report.rows.map((row) => [
    pdfText(row.label),
    ...row.values.map((v) => statusText[v] ?? '—'),
    pdfText(row.conclusion),
  ])
  autoTable(doc, {
    startY: y,
    head: [head1],
    body: body1,
    theme: 'grid',
    tableWidth: R - M,
    margin: { top: 24, bottom: 18, left: M, right: M },
    styles: {
      font: 'helvetica',
      fontSize: 6.6,
      cellPadding: 1.5,
      textColor: INK,
      lineColor: LINE,
      lineWidth: 0.15,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: 5.8,
      fillColor: [242, 239, 227],
      textColor: MUTED,
      lineColor: LINE,
      lineWidth: 0.15,
    },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold' },
      [head1.length - 1]: { cellWidth: 36 },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return
      if (data.column.index >= 1 && data.column.index <= report.reps.length) {
        const status = report.rows[data.row.index]?.values[data.column.index - 1]
        data.cell.styles.halign = 'center'
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.fontSize = 5.8
        data.cell.styles.textColor = status === 'ok' ? GREEN : status === 'warn' ? AMBER : status === 'error' ? RED : MUTED
      }
    },
    didDrawPage: drawMiniHeader,
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5

  // ---- tabela 2 (desenhada à mão: garante que a referência longa quebre linha) ----
  y = sectionTitle('O que funcionou', y + 2)
  const colX = [M, M + 40, M + 76]
  const colW = [38, 34, R - (M + 76)]
  const workedHeaders = ['Elemento', 'Resultado', 'Referência']
  const drawWorkedHead = (at: number): number => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.8)
    doc.setTextColor(...MUTED)
    workedHeaders.forEach((h, i) => doc.text(h.toUpperCase(), colX[i], at))
    doc.setDrawColor(...MUTED)
    doc.setLineWidth(0.25)
    doc.line(M, at + 1.8, R, at + 1.8)
    return at + 5
  }
  if (report.worked.length > 0) {
    y = drawWorkedHead(y)
    for (const item of report.worked) {
      const cells = [
        doc.splitTextToSize(pdfText(item.element), colW[0] - 2) as string[],
        doc.splitTextToSize(pdfText(item.result), colW[1] - 2) as string[],
        doc.splitTextToSize(pdfText(item.reference), colW[2] - 2) as string[],
      ]
      const lines = Math.max(...cells.map((c) => c.length))
      const rowH = lines * 3 + 3.2
      if (y + rowH > PAGE_H - 18) {
        doc.addPage()
        drawMiniHeader()
        y = drawWorkedHead(24)
      }
      cells.forEach((cell, i) => {
        doc.setFont('helvetica', i === 0 ? 'bold' : 'normal')
        doc.setFontSize(i === 0 ? 6.8 : i === 1 ? 6.6 : 6.1)
        doc.setTextColor(...(i === 2 ? MUTED : INK))
        cell.forEach((line, li) => doc.text(line, colX[i], y + 2.4 + li * 3))
      })
      y += rowH
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.2)
      doc.line(M, y, R, y)
    }
    y += 5
  } else {
    y = paragraph('Nenhum critério passou em 70% das repetições. Use os três pontos abaixo como prioridade.', y, {
      size: 7.5,
      color: MUTED,
    })
    y += 4
  }

  // ---- próxima sessão ----
  y = sectionTitle('Próxima sessão: 3 pontos', y)
  report.recommendations.forEach((rec, i) => {
    y = ensureSpace(y, 18)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...GREEN)
    doc.text(`0${i + 1}`, M, y + 3)
    doc.setTextColor(...INK)
    const lines = doc.splitTextToSize(pdfText(rec), R - M - 10) as string[]
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    lines.forEach((line, li) => {
      y = ensureSpace(y, 4.3)
      doc.text(line, M + 8, y + 3)
      y += 4.2
      if (li === lines.length - 1) y += 2.4
    })
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, y, R, y)
    y += 3
  })

  // ---- aviso (bloco atômico: nunca corta no meio) ----
  const disclaimer =
    'Este app não substitui um profissional. O relatório vem de uma câmera 2D e de faixas de referência de treino, não de um diagnóstico. Não é conselho médico. Pare se sentir dor e procure um educador físico, fisioterapeuta ou médico.'
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.8)
  const disclaimerLines = doc.splitTextToSize(pdfText(disclaimer), R - M) as string[]
  const metaLine = `Processado no aparelho · nenhum vídeo enviado · ${new Date(report.date).toLocaleDateString('pt-BR')}`
  const disclaimerH = disclaimerLines.length * 2.9 + 8
  if (y + 3 + disclaimerH > PAGE_H - 16) {
    doc.addPage()
    drawMiniHeader()
    y = 28
  }
  y += 3
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.25)
  doc.line(M, y, R, y)
  y += 4
  doc.setFontSize(5.8)
  doc.setTextColor(...MUTED)
  disclaimerLines.forEach((line, i) => doc.text(line, M, y + i * 2.9))
  y += disclaimerLines.length * 2.9 + 2
  doc.setFontSize(5.4)
  doc.setTextColor(140, 143, 124)
  doc.text(metaLine, M, y)

  // ---- rodapé em todas as páginas ----
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, PAGE_H - 12, R, PAGE_H - 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.6)
    doc.setTextColor(...MUTED)
    doc.text('Personal Trainer IA · gerado no próprio aparelho', M, PAGE_H - 8)
    doc.text(`Página ${p} de ${total}`, R, PAGE_H - 8, { align: 'right' })
  }

  const filename = downloadFileName(report, 'pdf')
  downloadBlob(doc.output('blob'), filename)
  return filename
}

export async function exportReport(
  format: ExportFormat,
  report: SessionReport,
  node: HTMLElement,
): Promise<string> {
  try {
    return format === 'png' ? await exportPng(node, report) : await exportPdf(report)
  } catch (err) {
    if (err instanceof Error && err.message) throw err
    throw new Error(FALLBACK_MESSAGE)
  }
}
