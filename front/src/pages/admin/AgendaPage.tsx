import { useMemo, useState } from "react"
import { useParams, useSearchParams } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import { toast } from "sonner"
import { addDays, eachDayOfInterval, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns"
import { ptBR } from "date-fns/locale"
import type { DayButtonProps } from "react-day-picker"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Card } from "@/components/ui/card"
import { Calendar, CalendarDayButton } from "@/components/ui/calendar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { StatusChip } from "@/components/shared/StatusChip"
import { NovoAgendamentoDialog } from "@/components/agenda/NovoAgendamentoDialog"
import { DetalhesAgendamentoDialog } from "@/components/agenda/DetalhesAgendamentoDialog"
import { getAgendaDay, getAgendaRange, getAgendamento, patchAgendamentoStatus } from "@/api/admin/agenda"
import { cn } from "@/lib/utils"
import { rotuloConfirmacaoCliente, type AgendaListResponse, type Agendamento } from "@/types/agenda"

type ViewMode = "dia" | "semana" | "mes"

const agendaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

function AgendaDayButton(props: DayButtonProps) {
  if (!props.modifiers.hasBooking) return <CalendarDayButton {...props} />

  return (
    <CalendarDayButton
      {...props}
      aria-label={`${props["aria-label"]}, com agendamento`}
      className={cn(
        props.className,
        "relative after:pointer-events-none after:absolute after:bottom-1 after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-primary data-[selected-single=true]:after:bg-current"
      )}
    />
  )
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

function formatDate(iso: string) {
  return format(new Date(iso), "EEE d/MM", { locale: ptBR })
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

interface AgendamentoCardProps {
  item: Agendamento
  showDate?: boolean
  onDetalhes: (item: Agendamento) => void
  onCancelar: (item: Agendamento) => void
}

function AgendamentoCard({ item, showDate, onDetalhes, onCancelar }: AgendamentoCardProps) {
  const inicio = formatTime(item.data_hora_inicio)
  const fim = formatTime(item.data_hora_fim)
  const isCancelado = item.status === "CANCELADO"
  const confirmacao = rotuloConfirmacaoCliente(item.confirmacao_cliente)

  return (
    <div className={cn("flex gap-4 py-4 border-b border-border last:border-0", isCancelado && "opacity-50")}>
      <div className="w-16 shrink-0 text-right">
        <p className="text-sm font-semibold text-primary">{inicio}</p>
        <p className="text-xs text-muted-foreground">{fim}</p>
        {showDate && (
          <p className="text-xs text-muted-foreground mt-0.5">{formatDate(item.data_hora_inicio)}</p>
        )}
      </div>

      <div className="flex flex-col items-center gap-1 shrink-0">
        <div className="w-2 h-2 rounded-full bg-primary mt-1" />
        <div className="w-px flex-1 bg-border" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <p className="text-sm font-semibold text-foreground">{item.cliente_nome}</p>
            <p className="text-xs text-muted-foreground">
              {item.servico.nome}
              {(item.servico.incrementos?.length ?? 0) > 0
                ? ` (${item.servico.incrementos!.map((i) => i.nome).join(" + ")})`
                : ""}
            </p>
            {confirmacao && <p className="text-xs text-muted-foreground">{confirmacao}</p>}
          </div>
          <StatusChip status={item.status} />
        </div>
        {!isCancelado && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              className="rounded-full text-xs h-7"
              onClick={() => onDetalhes(item)}
            >
              Detalhes
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-full text-xs h-7 text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onCancelar(item)}
            >
              Cancelar
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export function AgendaPage() {
  const { slug } = useParams<{ slug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const linkedId = searchParams.get("agendamento")
  const qc = useQueryClient()
  const [selectedDate, setSelectedDate] = useState<Date>(new Date())
  const [calendarMonth, setCalendarMonth] = useState(() => startOfMonth(selectedDate))
  const [viewMode, setViewMode] = useState<ViewMode>("dia")
  const [novoOpen, setNovoOpen] = useState(false)
  const [detalhesItem, setDetalhesItem] = useState<Agendamento | null>(null)
  const [cancelarItem, setCancelarItem] = useState<Agendamento | null>(null)
  const linkedBooking = useQuery({
    queryKey: ["agenda-detail", slug, linkedId],
    queryFn: () => getAgendamento(slug!, linkedId!),
    enabled: Boolean(slug && linkedId),
    retry: false,
  })
  const detail = linkedId ? linkedBooking.data ?? null : detalhesItem

  function selectDate(date: Date) {
    setSelectedDate(date)
    setCalendarMonth(startOfMonth(date))
  }

  function closeDetails() {
    setDetalhesItem(null)
    if (linkedId) {
      const next = new URLSearchParams(searchParams)
      next.delete("agendamento")
      setSearchParams(next, { replace: true })
    }
  }

  const range = useMemo(() => {
    if (viewMode === "dia") {
      return { start: selectedDate, end: selectedDate }
    }
    if (viewMode === "semana") {
      return {
        start: startOfWeek(selectedDate, { locale: ptBR }),
        end: endOfWeek(selectedDate, { locale: ptBR }),
      }
    }
    return {
      start: startOfMonth(selectedDate),
      end: endOfMonth(selectedDate),
    }
  }, [viewMode, selectedDate])

  const queryKey = useMemo(
    () => ["agenda", slug, viewMode, format(range.start, "yyyy-MM-dd"), format(range.end, "yyyy-MM-dd")] as const,
    [slug, viewMode, range.start, range.end]
  )

  const { data: agendaResp, isLoading } = useQuery({
    queryKey: [...queryKey],
    queryFn: (): Promise<AgendaListResponse> =>
      viewMode === "dia"
        ? getAgendaDay(slug!, selectedDate)
        : getAgendaRange(slug!, range.start, range.end),
    enabled: !!slug,
  })

  const agendamentos = agendaResp?.agendamentos ?? []
  const calendarStart = startOfWeek(startOfMonth(calendarMonth), { locale: ptBR })
  const calendarEnd = endOfWeek(endOfMonth(calendarMonth), { locale: ptBR })
  const { data: calendarAgenda } = useQuery({
    queryKey: ["agenda", slug, "calendar", format(calendarStart, "yyyy-MM-dd"), format(calendarEnd, "yyyy-MM-dd")],
    queryFn: () => getAgendaRange(slug!, calendarStart, calendarEnd),
    enabled: Boolean(slug),
    staleTime: 0,
  })
  const bookingRanges = calendarAgenda?.agendamentos
    .filter((item) => item.status !== "CANCELADO")
    .map((item) => ({
      start: agendaDate.format(new Date(item.data_hora_inicio)),
      end: agendaDate.format(new Date(new Date(item.data_hora_fim).getTime() - 1)),
    })) ?? []
  const bookedDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd }).filter((day) => {
    const key = format(day, "yyyy-MM-dd")
    return bookingRanges.some(({ start, end }) => start <= key && key <= end)
  })

  const { mutate: confirmarCancelamento, isPending: canceling } = useMutation({
    mutationFn: ({ id }: { id: string }) => patchAgendamentoStatus(slug!, id, { status: "CANCELADO" }),
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: ["agenda", slug] })
      const previousEntries = qc.getQueriesData<AgendaListResponse>({ queryKey: ["agenda", slug] })
      previousEntries.forEach(([key, previous]) => {
        if (!previous) return
        qc.setQueryData(key, {
          ...previous,
          agendamentos: previous.agendamentos.map((a) =>
            a.id === id ? { ...a, status: "CANCELADO" as const } : a
          ),
        })
      })
      return { previousEntries }
    },
    onError: (err, _v, ctx) => {
      ctx?.previousEntries?.forEach(([key, data]) => {
        qc.setQueryData(key, data)
      })
      const apiMsg =
        isAxiosError(err) &&
        err.response?.data &&
        typeof err.response.data === "object" &&
        err.response.data !== null &&
        "message" in err.response.data
          ? String((err.response.data as { message: unknown }).message)
          : null
      toast.error(apiMsg ?? "Não foi possível cancelar o agendamento.")
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard", slug] })
      setCancelarItem(null)
      toast.success("Agendamento cancelado.")
    },
  })

  const headerSubtitle = useMemo(() => {
    if (!agendaResp) return null
    const { inicio, fim } = agendaResp.periodo
    if (inicio === fim) return capitalize(format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR }))
    return `${format(new Date(inicio + "T12:00:00"), "d/MM", { locale: ptBR })} — ${format(
      new Date(fim + "T12:00:00"),
      "d/MM/yyyy",
      { locale: ptBR }
    )}`
  }, [agendaResp, selectedDate])

  const activeCount = agendamentos.filter((a) => a.status !== "CANCELADO").length

  const viewButtons: { key: ViewMode; label: string }[] = [
    { key: "dia", label: "Dia" },
    { key: "semana", label: "Semana" },
    { key: "mes", label: "Mês" },
  ]

  const emptyCopy =
    viewMode === "dia"
      ? "Nenhum agendamento neste dia"
      : "Nenhum agendamento neste período"

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-foreground font-playfair">Agenda</h1>

        <div className="flex rounded-full border border-border overflow-hidden">
          {viewButtons.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setViewMode(key)}
              className={cn(
                "px-4 py-1.5 text-sm font-medium transition-colors",
                viewMode === key
                  ? "bg-primary text-primary-foreground"
                  : "bg-background text-foreground hover:bg-accent"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[auto_1fr] gap-4 items-start">
        <Card className="border border-border p-1 w-fit bg-white">
          <Calendar
            mode="single"
            month={calendarMonth}
            onMonthChange={setCalendarMonth}
            selected={selectedDate}
            onSelect={(d) => {
              if (!d) return
              selectDate(d)
              setViewMode("dia")
            }}
            modifiers={{ hasBooking: bookedDays }}
            components={{ DayButton: AgendaDayButton }}
            locale={ptBR}
            className="p-3 bg-white"
          />
        </Card>

        <Card className="border border-border min-h-[400px] pb-0 gap-0">
          <div className="flex items-center justify-between gap-3 px-5 pb-4 border-b border-border">
            <div>
              <p className="text-base font-semibold text-foreground">
                {headerSubtitle ??
                  capitalize(format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR }))}
              </p>
              {isLoading ? (
                <Skeleton className="h-3 w-28 mt-1" />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {activeCount} {activeCount === 1 ? "agendamento" : "agendamentos"}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              {viewMode === "dia" && (
                <>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-full"
                    aria-label="Dia anterior"
                    onClick={() => selectDate(addDays(selectedDate, -1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-full"
                    onClick={() => selectDate(new Date())}
                  >
                    Hoje
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-full"
                    aria-label="Próximo dia"
                    onClick={() => selectDate(addDays(selectedDate, 1))}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </>
              )}
              <Button size="sm" className="rounded-full gap-1.5 ml-1" onClick={() => setNovoOpen(true)}>
                <Plus className="h-4 w-4" />
                Novo
              </Button>
            </div>
          </div>

          <div className="px-5">
            {isLoading ? (
              <div className="space-y-0">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex gap-4 py-4 border-b border-border last:border-0">
                    <div className="w-16 shrink-0 space-y-1">
                      <Skeleton className="h-4 w-12 ml-auto" />
                      <Skeleton className="h-3 w-10 ml-auto" />
                    </div>
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-24" />
                      <div className="flex gap-2">
                        <Skeleton className="h-7 w-20 rounded-full" />
                        <Skeleton className="h-7 w-20 rounded-full" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : agendamentos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <p className="text-sm font-medium text-foreground">{emptyCopy}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Clique em &quot;+ Novo&quot; para adicionar um agendamento manualmente
                </p>
              </div>
            ) : (
              agendamentos.map((item) => (
                <AgendamentoCard
                  key={item.id}
                  item={item}
                  showDate={viewMode !== "dia"}
                  onDetalhes={setDetalhesItem}
                  onCancelar={setCancelarItem}
                />
              ))
            )}
          </div>
        </Card>
      </div>

      <NovoAgendamentoDialog
        open={novoOpen}
        onOpenChange={setNovoOpen}
        slug={slug!}
        initialDate={selectedDate}
      />

      {linkedId && linkedBooking.isPending && (
        <p role="status" className="text-sm text-muted-foreground">Carregando agendamento…</p>
      )}
      {linkedId && linkedBooking.isError && (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-sm text-destructive">Não foi possível abrir o agendamento.</p>
          <Button variant="ghost" onClick={closeDetails}>Dispensar</Button>
        </div>
      )}
      <DetalhesAgendamentoDialog
        agendamento={detail}
        open={!!detail}
        onOpenChange={(o) => {
          if (!o) closeDetails()
        }}
        slug={slug!}
      />

      <AlertDialog open={!!cancelarItem} onOpenChange={(o) => { if (!o) setCancelarItem(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar agendamento?</AlertDialogTitle>
            <AlertDialogDescription>
              O agendamento de <strong>{cancelarItem?.cliente_nome}</strong> (
              {cancelarItem?.servico.nome}) será cancelado. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={canceling}
              onClick={() => {
                if (!cancelarItem) return
                confirmarCancelamento({ id: cancelarItem.id })
              }}
            >
              {canceling ? "Cancelando..." : "Sim, cancelar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
