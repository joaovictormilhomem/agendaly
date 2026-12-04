import vine from '@vinejs/vine'

export const confirmacaoHorasValidator = vine.compile(
  vine.object({
    horas: vine.number().min(1).max(168).withoutDecimals().nullable(),
  })
)

export const confirmacaoRespostaValidator = vine.compile(
  vine.object({
    acao: vine.enum(['confirmar', 'cancelar'] as const),
  })
)

export const confirmacaoWhatsappValidator = vine.compile(
  vine.object({
    user_id: vine.string().uuid(),
    numero: vine.string().trim().minLength(8).maxLength(20),
    texto: vine.string().trim().minLength(1).maxLength(500),
    quoted_message_id: vine.string().trim().maxLength(255).nullable().optional(),
  })
)
