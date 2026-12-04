import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import crypto from 'node:crypto'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Agendamento from '#models/agendamento'
import AgendamentoCancelamento from '#models/agendamento_cancelamento'
import Disponibilidade from '#models/disponibilidade'
import WhatsappMensagem from '#models/whatsapp_mensagem'
import { createUserNotification } from '#services/user_notifications_service'
import NotificacaoAgendamentoService from '#services/notificacao_agendamento_service'
import { AGENDA_TIME_ZONE, invalidateSlotCacheForUser } from '#services/slot_engine_service'

const notificacao = new NotificacaoAgendamentoService()

export type AcaoConfirmacao = 'confirmar' | 'cancelar'

export type ResultadoConfirmacao = {
  erro: 'nao_encontrado' | 'expirado' | 'cancelado' | 'ja_confirmado' | 'ocupado' | null
  ag?: Agendamento
  mudou?: boolean
}

export function interpretarRespostaWhatsapp(texto: string): AcaoConfirmacao | null {
  const normalizado = texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, '')

  if (['1', 'sim', 'confirmar', 'confirmo', 'confirmado', 'confirme'].includes(normalizado)) {
    return 'confirmar'
  }
  if (['2', 'nao', 'cancelar', 'cancelo', 'cancelado', 'cancele'].includes(normalizado)) {
    return 'cancelar'
  }
  return null
}

export function numerosEquivalentes(a: string, b: string) {
  const esquerda = nucleo(a)
  const direita = nucleo(b)
  if (!esquerda || !direita) return false
  return esquerda === direita || semNonoDigito(esquerda) === semNonoDigito(direita)
}

/**
 * Aplica a resposta do cliente. O agendamento precisa estar bloqueado na transação
 * e com o serviço carregado.
 */
export async function aplicarRespostaConfirmacao(
  ag: Agendamento,
  acao: AcaoConfirmacao,
  trx: TransactionClientContract
): Promise<ResultadoConfirmacao> {
  if (ag.dataHoraInicio <= DateTime.now()) return { erro: 'expirado', ag }
  if (ag.status === 'CANCELADO' || ag.confirmacaoCliente === 'cancelado') {
    return { erro: 'cancelado', ag }
  }
  if (ag.confirmacaoCliente === 'confirmado') return { erro: 'ja_confirmado', ag }

  if (acao === 'cancelar') {
    ag.status = 'CANCELADO'
    ag.confirmacaoCliente = 'cancelado'
    await ag.useTransaction(trx).save()
    await AgendamentoCancelamento.create(
      {
        id: crypto.randomUUID(),
        agendamentoId: ag.id,
        motivo: 'Cancelado pelo cliente na confirmação',
      },
      { client: trx }
    )
    await createUserNotification(trx, {
      userId: ag.userId,
      kind: 'BOOKING_CLIENT_CANCELLED',
      targetId: ag.id,
      description: `${ag.clienteNome} cancelou o agendamento de ${ag.servico.nome}.`,
    })
    return { erro: null, ag, mudou: true }
  }

  if (ag.status === 'PENDENTE') {
    const ocupado = await horarioOcupado(ag, trx)
    if (ocupado) return { erro: 'ocupado', ag }
    ag.status = 'CONFIRMADO'
    ag.statusConfirmacao = 'confirmado_pelo_cliente'
  }
  ag.confirmacaoCliente = 'confirmado'
  await ag.useTransaction(trx).save()
  await createUserNotification(trx, {
    userId: ag.userId,
    kind: 'BOOKING_CLIENT_CONFIRMED',
    targetId: ag.id,
    description: `${ag.clienteNome} confirmou o agendamento de ${ag.servico.nome}.`,
  })
  return { erro: null, ag, mudou: true }
}

export async function receberRespostaWhatsapp(entrada: {
  userId: string
  numero: string
  texto: string
  quotedMessageId: string | null
}) {
  const acao = interpretarRespostaWhatsapp(entrada.texto)
  if (!acao) return { tratado: false }

  const candidato = await localizarAgendamento(entrada)
  if (!candidato) return { tratado: false }

  const resultado = await db.transaction(async (trx) => {
    const ag = await Agendamento.query({ client: trx })
      .where('id', candidato.id)
      .forUpdate()
      .preload('servico')
      .first()
    if (!ag) return { erro: 'nao_encontrado' as const }
    return aplicarRespostaConfirmacao(ag, acao, trx)
  })

  if (resultado.mudou && resultado.ag) invalidateSlotCacheForUser(resultado.ag.userId)
  if (resultado.ag) {
    const quando = resultado.ag.dataHoraInicio.setZone(AGENDA_TIME_ZONE).toFormat("dd/MM/yyyy 'às' HH:mm")
    const corpo = textoParaCliente(resultado, quando)
    if (corpo) await notificacao.responderConfirmacaoCliente(resultado.ag, corpo)
  }
  return { tratado: true }
}

async function localizarAgendamento(entrada: {
  userId: string
  numero: string
  quotedMessageId: string | null
}) {
  if (entrada.quotedMessageId) {
    const mensagem = await WhatsappMensagem.query()
      .where('user_id', entrada.userId)
      .where('message_id', entrada.quotedMessageId)
      .where('contexto', 'confirmacao_cliente')
      .preload('agendamento', (q) => q.preload('servico'))
      .first()
    const agendamento = mensagem?.agendamento
    if (agendamento && numerosEquivalentes(agendamento.clienteWhatsapp, entrada.numero)) return agendamento
  }

  const abertos = await Agendamento.query()
    .where('user_id', entrada.userId)
    .whereNotNull('confirmacao_solicitada_em')
    .whereIn('status', ['PENDENTE', 'CONFIRMADO'])
    .where('data_hora_inicio', '>', DateTime.now().toSQL()!)
    .orderBy('data_hora_inicio', 'asc')
    .preload('servico')

  return (
    abertos.find(
      (ag) => ag.confirmacaoCliente !== 'cancelado' && numerosEquivalentes(ag.clienteWhatsapp, entrada.numero)
    ) ?? null
  )
}

function textoParaCliente(resultado: ResultadoConfirmacao, quando: string) {
  if (resultado.erro === 'expirado') return 'Este horário já passou e não pode mais ser confirmado.'
  if (resultado.erro === 'cancelado') return `O horário de *${quando}* já está cancelado.`
  if (resultado.erro === 'ja_confirmado') return `O horário de *${quando}* já está confirmado.`
  if (resultado.erro === 'ocupado') return 'Este horário não está mais disponível. Responda *2* para cancelar.'
  if (resultado.ag?.confirmacaoCliente === 'cancelado') return `Agendamento de *${quando}* cancelado.`
  if (resultado.ag?.confirmacaoCliente === 'confirmado') {
    return `Presença confirmada para *${quando}*. Te esperamos!`
  }
  return null
}

function nucleo(valor: string) {
  const digitos = valor.replace(/\D/g, '')
  if (digitos.startsWith('55') && digitos.length > 11) return digitos.slice(2)
  return digitos
}

function semNonoDigito(nacional: string) {
  if (nacional.length === 11 && nacional[2] === '9') return nacional.slice(0, 2) + nacional.slice(3)
  return nacional
}

function rangesOverlap(a0: DateTime, a1: DateTime, b0: DateTime, b1: DateTime) {
  return a0 < b1 && b0 < a1
}

async function horarioOcupado(ag: Agendamento, trx: TransactionClientContract) {
  const disp = await Disponibilidade.query({ client: trx }).where('user_id', ag.userId).first()
  const intervalo = disp?.intervaloAtendimentoMinutos ?? 0
  const inicioBusca = ag.dataHoraInicio.minus({ minutes: intervalo })
  const fimBusca = ag.dataHoraFim.plus({ minutes: intervalo })
  const outros = await Agendamento.query({ client: trx })
    .where('user_id', ag.userId)
    .whereNot('id', ag.id)
    .where('status', 'CONFIRMADO')
    .where('data_hora_inicio', '<', fimBusca.toISO()!)
    .where('data_hora_fim', '>', inicioBusca.toISO()!)

  const c0 = ag.dataHoraInicio
  const c1 = ag.dataHoraFim.plus({ minutes: intervalo })
  return outros.some((outro) =>
    rangesOverlap(c0, c1, outro.dataHoraInicio, outro.dataHoraFim.plus({ minutes: intervalo }))
  )
}
