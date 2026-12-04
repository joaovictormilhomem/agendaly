import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import crypto from 'node:crypto'
import Agendamento from '#models/agendamento'
import Configuracao from '#models/configuracao'
import NotificacaoAgendamentoService from '#services/notificacao_agendamento_service'

const notificacao = new NotificacaoAgendamentoService()

/**
 * Envia o pedido de confirmação quando o horário entra na janela
 * configurada pelo profissional (horas antes do início).
 */
export default class ConfirmacaoClienteService {
  async processar() {
    const ids = await db
      .from('agendamentos as a')
      .join('configuracoes as c', 'c.user_id', 'a.user_id')
      .whereIn('a.status', ['PENDENTE', 'CONFIRMADO'])
      .whereNull('a.confirmacao_solicitada_em')
      .whereNull('a.confirmacao_cliente')
      .where('c.confirmacao_cliente_horas', '>', 0)
      .where('a.data_hora_inicio', '>', db.raw('clock_timestamp()'))
      .whereRaw(
        "a.data_hora_inicio <= clock_timestamp() + (c.confirmacao_cliente_horas * interval '1 hour')"
      )
      .select('a.id')
      .limit(40)

    for (const row of ids) {
      const agendamento = await this.reservarEnvio(row.id as string)
      if (!agendamento) continue
      try {
        await notificacao.solicitarConfirmacaoCliente(agendamento)
      } catch (err) {
        logger.error({ err, agendamentoId: agendamento.id }, '[confirmacao-cliente] falha ao enviar')
      }
    }
  }

  private async reservarEnvio(id: string): Promise<Agendamento | null> {
    return db.transaction(async (trx) => {
      const ag = await Agendamento.query({ client: trx }).where('id', id).forUpdate().first()
      if (!ag || ag.confirmacaoSolicitadaEm || ag.confirmacaoCliente) return null
      if (ag.status !== 'PENDENTE' && ag.status !== 'CONFIRMADO') return null
      if (ag.dataHoraInicio <= DateTime.now()) return null

      const config = await Configuracao.query({ client: trx }).where('user_id', ag.userId).first()
      const horas = config?.confirmacaoClienteHoras ?? 0
      if (horas <= 0) return null
      if (ag.dataHoraInicio > DateTime.now().plus({ hours: horas })) return null

      if (!ag.confirmacaoToken) ag.confirmacaoToken = crypto.randomBytes(24).toString('hex')
      ag.confirmacaoSolicitadaEm = DateTime.now()
      await ag.useTransaction(trx).save()
      return ag
    })
  }
}
