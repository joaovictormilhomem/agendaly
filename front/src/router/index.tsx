import { createBrowserRouter, Navigate } from "react-router-dom"
import { ProtectedRoute } from "./ProtectedRoute"
import { AdminLayout } from "@/layouts/AdminLayout"
import { MasterLayout } from "@/layouts/MasterLayout"
import { LoginPage } from "@/pages/auth/LoginPage"
import { MasterDashboardPage } from "@/pages/master/MasterDashboardPage"
import { MasterAccessPage } from "@/pages/master/MasterAccessPage"
import { MasterTicketsPage } from "@/pages/master/MasterTicketsPage"
import { TicketDetailPage } from "@/pages/support/TicketDetailPage"
import { AjudaPage } from "@/pages/admin/AjudaPage"
import { DashboardPage } from "@/pages/admin/DashboardPage"
import { AgendaPage } from "@/pages/admin/AgendaPage"
import { PersonalizarPage } from "@/pages/admin/PersonalizarPage"
import { ServicosPage } from "@/pages/admin/ServicosPage"
import { DisponibilidadePage } from "@/pages/admin/DisponibilidadePage"
import { WhatsappPage } from "@/pages/admin/WhatsappPage"
import { LandingPage } from "@/pages/public/LandingPage"
import { AgendarPage } from "@/pages/public/AgendarPage"
import { ConfirmarAgendamentoPage } from "@/pages/public/ConfirmarAgendamentoPage"

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    element: <ProtectedRoute requiredRole="SUPERADMIN" />,
    children: [
      {
        path: "/master",
        element: <MasterLayout />,
        children: [
          { index: true, element: <Navigate to="/master/dashboard" replace /> },
          { path: "dashboard", element: <MasterDashboardPage /> },
          { path: "acessar/:slug", element: <MasterAccessPage /> },
          { path: "suporte", element: <MasterTicketsPage /> },
          { path: "suporte/:id", element: <TicketDetailPage staff /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/admin/:slug",
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: "dashboard", element: <DashboardPage /> },
          { path: "agenda", element: <AgendaPage /> },
          { path: "servicos", element: <ServicosPage /> },
          { path: "disponibilidade", element: <DisponibilidadePage /> },
          { path: "whatsapp", element: <WhatsappPage /> },
          { path: "mensagens", element: <Navigate to="../whatsapp" replace /> },
          { path: "personalizar", element: <PersonalizarPage /> },
          { path: "ajuda", element: <AjudaPage /> },
          { path: "ajuda/:id", element: <TicketDetailPage /> },
        ],
      },
    ],
  },
  {
    path: "/",
    element: <Navigate to="/login" replace />,
  },
  {
    path: "/confirmar/:token",
    element: <ConfirmarAgendamentoPage />,
  },
  {
    path: ":slug",
    element: <LandingPage />,
  },
  {
    path: ":slug/agendar",
    element: <AgendarPage />,
  },
  {
    path: "*",
    element: <Navigate to="/login" replace />,
  },
])
