import env from '#start/env'
import { receberRespostaWhatsapp } from '#services/resposta_confirmacao_service'
import { confirmacaoWhatsappValidator } from '#validators/confirmacao_cliente'
import type { HttpContext } from '@adonisjs/core/http'
import { timingSafeEqual } from 'node:crypto'

export default class InternalWhatsappController {
  /**
   * POST /api/internal/whatsapp/incoming
   * O worker encaminha a resposta do cliente (1 confirma, 2 cancela).
   */
  async incoming({ request, response }: HttpContext) {
    const secret = env.get('WHATSAPP_BRIDGE_SECRET')
    if (!secret || !segredoConfere(request.header('authorization'), secret)) {
      return response.unauthorized({ message: 'Não autorizado' })
    }

    const body = await request.validateUsing(confirmacaoWhatsappValidator)
    const resultado = await receberRespostaWhatsapp({
      userId: body.user_id,
      numero: body.numero,
      texto: body.texto,
      quotedMessageId: body.quoted_message_id ?? null,
    })
    return response.ok(resultado)
  }
}

function segredoConfere(authorization: string | undefined, secret: string) {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : ''
  const recebido = Buffer.from(token)
  const esperado = Buffer.from(secret)
  if (recebido.length !== esperado.length) return false
  return timingSafeEqual(recebido, esperado)
}
