import { apiClient } from "@/api/client"

export interface ConfirmacaoPublica {
  cliente_nome: string
  profissional: string
  servico: string
  data_hora_inicio: string
  status: "PENDENTE" | "CONFIRMADO" | "CANCELADO"
  resposta: "confirmado" | "cancelado" | null
  expirado: boolean
}

export async function getConfirmacaoPublica(token: string): Promise<ConfirmacaoPublica> {
  const { data } = await apiClient.get<ConfirmacaoPublica>(`/api/public/confirmacao/${token}`)
  return data
}

export async function responderConfirmacaoPublica(
  token: string,
  acao: "confirmar" | "cancelar"
): Promise<ConfirmacaoPublica> {
  const { data } = await apiClient.post<ConfirmacaoPublica>(`/api/public/confirmacao/${token}`, { acao })
  return data
}
