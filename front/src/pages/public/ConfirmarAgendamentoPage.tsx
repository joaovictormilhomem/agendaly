import { useState } from "react"
import { useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { isAxiosError } from "axios"
import { CalendarDays, Check, X } from "lucide-react"

import { getConfirmacaoPublica, responderConfirmacaoPublica } from "@/api/public/confirmacao"
import { Button } from "@/components/ui/button"

function mensagemErro(err: unknown) {
  if (isAxiosError(err)) {
    const data = err.response?.data as { message?: string } | undefined
    if (data?.message) return data.message
  }
  return "Não foi possível registrar sua resposta. Tente novamente."
}

export function ConfirmarAgendamentoPage() {
  const { token } = useParams<{ token: string }>()
  const queryClient = useQueryClient()
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  const consulta = useQuery({
    queryKey: ["confirmacao-publica", token],
    queryFn: () => getConfirmacaoPublica(token!),
    enabled: Boolean(token),
    retry: false,
  })

  const responder = useMutation({
    mutationFn: (acao: "confirmar" | "cancelar") => responderConfirmacaoPublica(token!, acao),
    onSuccess: (data) => {
      setErroAcao(null)
      queryClient.setQueryData(["confirmacao-publica", token], data)
    },
    onError: (err) => setErroAcao(mensagemErro(err)),
  })

  if (!token) {
    return <Estado titulo="Link inválido" texto="Abra novamente o link enviado no WhatsApp." />
  }

  if (consulta.isPending) {
    return <Estado titulo="Carregando…" texto="Buscando os dados do agendamento." />
  }

  if (consulta.isError) {
    return (
      <Estado
        titulo="Não encontramos este agendamento"
        texto="O link pode estar incompleto ou o horário já foi removido."
      />
    )
  }

  const dados = consulta.data
  const inicio = new Date(dados.data_hora_inicio)
  const quando = Number.isNaN(inicio.getTime())
    ? dados.data_hora_inicio
    : format(inicio, "EEEE, d 'de' MMMM 'às' HH:mm", { locale: ptBR })

  const encerrado = dados.resposta !== null || dados.status === "CANCELADO" || dados.expirado

  let resultado: string | null = null
  if (dados.resposta === "confirmado") resultado = "Presença confirmada. Te esperamos no horário combinado."
  else if (dados.resposta === "cancelado" || dados.status === "CANCELADO") {
    resultado = "Este agendamento está cancelado."
  } else if (dados.expirado) resultado = "Este horário já passou."

  return (
    <div className="min-h-screen bg-background px-6 py-16">
      <div className="mx-auto w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="space-y-2 text-center">
          <p className="text-sm text-muted-foreground">{dados.profissional}</p>
          <h1 className="font-playfair text-3xl font-bold text-foreground">Confirmar agendamento</h1>
          <p className="text-sm text-muted-foreground">Olá, {dados.cliente_nome}. Você confirma este horário?</p>
        </div>

        <div className="space-y-2 rounded-xl bg-secondary/60 px-4 py-3">
          <p className="text-sm font-semibold text-foreground">{dados.servico}</p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>{quando}</span>
          </p>
        </div>

        {resultado && <p className="text-center text-sm text-foreground">{resultado}</p>}
        {erroAcao && <p className="text-center text-sm text-destructive">{erroAcao}</p>}

        {!encerrado && (
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              className="w-full"
              disabled={responder.isPending}
              onClick={() => responder.mutate("confirmar")}
            >
              <Check className="h-4 w-4" />
              {responder.isPending && responder.variables === "confirmar" ? "Confirmando…" : "Confirmar presença"}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full"
              disabled={responder.isPending}
              onClick={() => responder.mutate("cancelar")}
            >
              <X className="h-4 w-4" />
              {responder.isPending && responder.variables === "cancelar" ? "Cancelando…" : "Cancelar agendamento"}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

function Estado({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-sm space-y-2 text-center">
        <h1 className="font-playfair text-2xl font-bold text-foreground">{titulo}</h1>
        <p className="text-sm text-muted-foreground">{texto}</p>
      </div>
    </div>
  )
}
