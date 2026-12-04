import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import ConfirmacaoClienteService from '#services/confirmacao_cliente_service'

const service = new ConfirmacaoClienteService()
const INTERVALO_MS = 60_000
let emAndamento = false

async function ciclo() {
  if (emAndamento) return
  emAndamento = true
  try {
    await service.processar()
  } catch (err) {
    logger.error({ err }, '[confirmacao-cliente] falha no ciclo')
  } finally {
    emAndamento = false
  }
}

app.ready(() => {
  void ciclo()
  setInterval(() => {
    void ciclo()
  }, INTERVALO_MS)
})
