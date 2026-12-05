import { useMutation, useQueryClient } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import { toast } from "sonner"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Phone, Mail, Clock, CalendarDays, CheckCircle2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { StatusChip } from "@/components/shared/StatusChip"
import { patchAgendamentoStatus } from "@/api/admin/agenda"
import { rotuloConfirmacaoCliente, type AgendaListResponse, type Agendamento } from "@/types/agenda"

interface Props {
  agendamento: Agendamento | null
  open: boolean
  onOpenChange: (open: boolean) => void
  slug: string
}

function Detail({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex items-center justify-center w-8 h-8 rounded-full bg-secondary shrink-0">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium text-foreground">{value}</p>
      </div>
    </div>
  )
}

export function DetalhesAgendamentoDialog({ agendamento, open, onOpenChange, slug }: Props) {
  const qc = useQueryClient()

  const { mutate: confirmar, isPending: confirming } = useMutation({
    mutationFn: () => patchAgendamentoStatus(slug, agendamento!.id, { status: "CONFIRMADO" }),
    onMutate: async () => {
      const id = agendamento!.id
      await qc.cancelQueries({ queryKey: ["agenda", slug] })
      const previousEntries = qc.getQueriesData<AgendaListResponse>({ queryKey: ["agenda", slug] })
      previousEntries.forEach(([key, previous]) => {
        if (!previous) return
        qc.setQueryData(key, {
          ...previous,
          agendamentos: previous.agendamentos.map((a) =>
            a.id === id
              ? { ...a, status: "CONFIRMADO" as const, status_confirmacao: "confirmado_cliente" }
              : a
          ),
        })
      })
      return { previousEntries }
    },
    onError: (err, _v, ctx) => {
      ctx?.previousEntries?.forEach(([key, data]) => qc.setQueryData(key, data))
      const data = isAxiosError(err) ? (err.response?.data as { message?: string } | undefined) : undefined
      toast.error(data?.message ?? "Não foi possível confirmar este horário.")
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard", slug] })
      onOpenChange(false)
    },
  })

  if (!agendamento) return null

  const inicio = new Date(agendamento.data_hora_inicio)
  const fim = new Date(agendamento.data_hora_fim)
  const dateLabel = format(inicio, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })
  const timeLabel = `${format(inicio, "HH:mm")} – ${format(fim, "HH:mm")}`
  const confirmacao = rotuloConfirmacaoCliente(agendamento.confirmacao_cliente)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="font-playfair">{agendamento.cliente_nome}</DialogTitle>
            <StatusChip status={agendamento.status} />
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-lg bg-secondary/50 px-3 py-2">
            <span className="text-xl">{agendamento.servico.emoji}</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{agendamento.servico.nome}</p>
              {(agendamento.servico.incrementos?.length ?? 0) > 0 && (
                <div className="text-xs text-muted-foreground">
                  {agendamento.servico.incrementos!.map((i) => i.nome).join(" + ")}
                  {" · "}
                  {agendamento.servico.preco.toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  })}
                <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                  {agendamento.servico.incrementos!.map((i) => (
                    <p key={i.id}>
                      {i.nome}
                      {(i.adicionais?.length ?? 0) > 0 && ` · ${i.adicionais!.map((adicional) => adicional.nome).join(" + ")}`}
                    </p>
                  ))}
                </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <Detail icon={CalendarDays} label="Data" value={dateLabel} />
            <Detail icon={Clock} label="Horário" value={timeLabel} />
            {agendamento.cliente_whatsapp && (
              <Detail icon={Phone} label="Telefone" value={agendamento.cliente_whatsapp} />
            )}
            {agendamento.cliente_email && (
              <Detail icon={Mail} label="E-mail" value={agendamento.cliente_email} />
            )}
            {confirmacao && <Detail icon={CheckCircle2} label="Confirmação do cliente" value={confirmacao} />}
          </div>
        </div>

        {agendamento.status === "PENDENTE" && (
          <DialogFooter>
            <Button
              className="rounded-full gap-1.5"
              disabled={confirming}
              onClick={() => confirmar()}
            >
              <CheckCircle2 className="h-4 w-4" />
              {confirming ? "Confirmando..." : "Confirmar agendamento"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
