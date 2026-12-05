import Agendamento from '#models/agendamento'
import User from '#models/user'
import { aplicarRespostaConfirmacao } from '#services/resposta_confirmacao_service'
import { invalidateSlotCacheForUser } from '#services/slot_engine_service'
import { confirmacaoRespostaValidator } from '#validators/confirmacao_cliente'
import db from '@adonisjs/lucid/services/db'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

const TOKEN = /^[a-f0-9]{48}$/

export default class PublicConfirmacaoController {
  /**
   * GET /api/public/confirmacao/:token
   */
  async show({ params, response }: HttpContext) {
    if (!TOKEN.test(params.token ?? '')) return response.notFound({ message: 'Link inválido' })

    const ag = await Agendamento.query()
      .where('confirmacao_token', params.token)
      .preload('servico')
      .preload('user', (q) => q.preload('configuracao'))
      .first()
    if (!ag) return response.notFound({ message: 'Agendamento não encontrado' })

    return response.ok(serializar(ag))
  }

  /**
   * POST /api/public/confirmacao/:token
   */
  async responder({ params, request, response }: HttpContext) {
    if (!TOKEN.test(params.token ?? '')) return response.notFound({ message: 'Link inválido' })
    const body = await request.validateUsing(confirmacaoRespostaValidator)

    const resultado = await db.transaction(async (trx) => {
      const previa = await Agendamento.query({ client: trx })
        .where('confirmacao_token', params.token)
        .first()
      if (!previa) return { erro: 'nao_encontrado' as const }
      await User.query({ client: trx }).where('id', previa.userId).forUpdate().first()
      const ag = await Agendamento.query({ client: trx })
        .where('id', previa.id)
        .forUpdate()
        .preload('servico')
        .first()
      if (!ag) return { erro: 'nao_encontrado' as const }
      return aplicarRespostaConfirmacao(ag, body.acao, trx)
    })

    if (resultado.erro === 'nao_encontrado') {
      return response.notFound({ message: 'Agendamento não encontrado' })
    }
    if (resultado.erro === 'expirado') {
      return response.status(410).send({ message: 'Este horário já passou.' })
    }
    if (resultado.erro === 'cancelado') {
      return response.conflict({ message: 'Este agendamento já foi cancelado.' })
    }
    if (resultado.erro === 'ja_confirmado') {
      return response.conflict({ message: 'Este agendamento já foi confirmado.' })
    }
    if (resultado.erro === 'ocupado') {
      return response.conflict({
        message: 'Este horário não está mais disponível. Você pode cancelar o pedido ou escolher outro horário.',
      })
    }

    if (resultado.mudou && resultado.ag) invalidateSlotCacheForUser(resultado.ag.userId)
    await resultado.ag!.load('user', (q) => q.preload('configuracao'))
    return response.ok(serializar(resultado.ag!))
  }
}

function serializar(ag: Agendamento) {
  const config = ag.user?.configuracao
  const profissional = (config?.nomeExibicao || config?.nomeProfissional || ag.user?.name || 'Profissional').trim()
  return {
    cliente_nome: ag.clienteNome,
    profissional,
    servico: ag.servico.nome,
    data_hora_inicio: ag.dataHoraInicio.toISO(),
    status: ag.status,
    resposta: ag.confirmacaoCliente,
    expirado: ag.dataHoraInicio <= DateTime.now(),
  }
}
