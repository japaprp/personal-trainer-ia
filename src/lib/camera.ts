export type CameraErrorKind =
  | 'sem-https'
  | 'sem-camera'
  | 'sem-suporte'
  | 'permissao'
  | 'em-uso'
  | 'desconhecida'

export interface CameraError {
  kind: CameraErrorKind
  title: string
  message: string
  hint: string
}

function cameraError(kind: CameraErrorKind): CameraError {
  switch (kind) {
    case 'sem-https':
      return {
        kind,
        title: 'A câmera precisa de uma conexão segura',
        message: 'O navegador só libera a câmera em endereços HTTPS ou no próprio celular (localhost).',
        hint: 'Abra o app pelo link HTTPS que o Yago recebeu. Não use um endereço http:// na rede local.',
      }
    case 'sem-camera':
      return {
        kind,
        title: 'Nenhuma câmera encontrada',
        message: 'O navegador não achou uma câmera neste aparelho.',
        hint: 'Confira se a câmera não está tampada ou desativada e tente de novo.',
      }
    case 'sem-suporte':
      return {
        kind,
        title: 'Este navegador não suporta câmera',
        message: 'O app precisa de um navegador com suporte a vídeo ao vivo.',
        hint: 'Use o Chrome atualizado no Android e abra o link de novo.',
      }
    case 'permissao':
      return {
        kind,
        title: 'Permissão da câmera negada',
        message: 'Sem a câmera não dá para desenhar o esqueleto nem contar repetições.',
        hint: 'No Chrome, toque no cadeado ao lado do endereço, permita a câmera e recarregue a página.',
      }
    case 'em-uso':
      return {
        kind,
        title: 'A câmera está em uso',
        message: 'Outro aplicativo está usando a câmera agora.',
        hint: 'Feche o app de câmera, o Instagram ou outra aba com vídeo e tente de novo.',
      }
    default:
      return {
        kind,
        title: 'Não foi possível ligar a câmera',
        message: 'O navegador recusou a câmera por um motivo desconhecido.',
        hint: 'Recarregue a página. Se continuar, feche outras abas com câmera e tente outra vez.',
      }
  }
}

export function describeCameraError(err: unknown): CameraError {
  if (!window.isSecureContext) return cameraError('sem-https')
  if (!navigator.mediaDevices?.getUserMedia) return cameraError('sem-suporte')
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return cameraError('permissao')
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return cameraError('sem-camera')
  if (name === 'NotReadableError' || name === 'TrackStartError') return cameraError('em-uso')
  return cameraError('desconhecida')
}

/**
 * Liga a câmera traseira (facingMode environment). Se o aparelho não tiver
 * traseira, tenta a frontal e, por último, qualquer câmera.
 */
export async function startCamera(): Promise<MediaStream> {
  if (!window.isSecureContext) throw cameraError('sem-https')
  if (!navigator.mediaDevices?.getUserMedia) throw cameraError('sem-suporte')

  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 960 },
        frameRate: { ideal: 30, max: 30 },
      },
      audio: false,
    },
    { video: { width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false },
    { video: true, audio: false },
  ]

  let lastError: unknown = null
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints)
    } catch (err) {
      lastError = err
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') break
    }
  }
  throw lastError ?? cameraError('desconhecida')
}

export function stopCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}
