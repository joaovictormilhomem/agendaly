/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import AuthController from '#controllers/auth_controller'
import UsersController from '#controllers/users_controller'
import ServicosController from '#controllers/servicos_controller'
import ProfileController from '#controllers/profile_controller'
import DisponibilidadeController from '#controllers/disponibilidade_controller'
import PublicSlotsController from '#controllers/public_slots_controller'
import PublicBookingsController from '#controllers/public_bookings_controller'
import AdminAgendaController from '#controllers/admin_agenda_controller'
import AdminDashboardController from '#controllers/admin_dashboard_controller'
import AdminSlotsController from '#controllers/admin_slots_controller'
import AdminWhatsappController from '#controllers/admin_whatsapp_controller'
import PortfolioController from '#controllers/portfolio_controller'
import SupportTicketsController from '#controllers/support_tickets_controller'
import UserNotificationsController from '#controllers/user_notifications_controller'
import PublicConfirmacaoController from '#controllers/public_confirmacao_controller'
import InternalWhatsappController from '#controllers/internal_whatsapp_controller'

router.get('/', () => {
  return { hello: 'world' }
})

router.post('/api/login', [AuthController, 'login'])
router.post('/api/refresh', [AuthController, 'refresh'])
router.post('/api/logout', [AuthController, 'logout']).use(middleware.jwtAuth())
router.patch('/api/me/senha', [AuthController, 'changePassword']).use(middleware.jwtAuth())
router
  .get('/api/me/notifications', [UserNotificationsController, 'index'])
  .use(middleware.jwtAuth({ trackActivity: false }))
router.patch('/api/me/notifications/read', [UserNotificationsController, 'read']).use(middleware.jwtAuth())

router.post('/api/support/tickets', [SupportTicketsController, 'store']).use(middleware.jwtAuth())
router
  .get('/api/support/tickets', [SupportTicketsController, 'index'])
  .use(middleware.jwtAuth())
  .use(middleware.superadmin())
router.get('/api/support/tickets/mine', [SupportTicketsController, 'mine']).use(middleware.jwtAuth())
router.get('/api/support/tickets/unread', [SupportTicketsController, 'unread']).use(middleware.jwtAuth())
router.get('/api/support/tickets/:id', [SupportTicketsController, 'show']).use(middleware.jwtAuth())
router.post('/api/support/tickets/:id/replies', [SupportTicketsController, 'reply']).use(middleware.jwtAuth())
router.patch('/api/support/tickets/:id/read', [SupportTicketsController, 'markRead']).use(middleware.jwtAuth())
router
  .patch('/api/support/tickets/:id/status', [SupportTicketsController, 'updateStatus'])
  .use(middleware.jwtAuth())
  .use(middleware.superadmin())

router.get('/api/me', async ({ authJwt, response }) => {
  if (!authJwt) return response.unauthorized()
  const user = authJwt.user
  return response.ok({
    id: user.id,
    role: user.role,
    slug: user.slug,
    email: user.email,
    name: user.name,
  })
}).use(middleware.jwtAuth())

router
  .get('/api/users', [UsersController, 'index'])
  .use(middleware.jwtAuth())
  .use(middleware.superadmin())

router
  .post('/api/users/impersonate/:slug', [UsersController, 'impersonate'])
  .use(middleware.jwtAuth())
  .use(middleware.superadmin())

router
  .post('/api/users', [UsersController, 'store'])
  .use(middleware.jwtAuth())
  .use(middleware.superadmin())

// Perfil — público
router.get('/api/public/:slug/perfil', [ProfileController, 'publicShow'])
router.get('/api/public/perfil-logo/:id', [ProfileController, 'logo'])
router.get('/api/public/:slug/portfolio', [PortfolioController, 'publicIndex'])
router.get('/api/public/portfolio/:id/imagem', [PortfolioController, 'image'])

// Perfil — admin
router
  .get('/api/admin/:slug/perfil', [ProfileController, 'show'])
  .use(middleware.jwtAuth())

router
  .put('/api/admin/:slug/perfil', [ProfileController, 'update'])
  .use(middleware.jwtAuth())

router.get('/api/admin/:slug/portfolio', [PortfolioController, 'index']).use(middleware.jwtAuth())
router.post('/api/admin/:slug/portfolio', [PortfolioController, 'store']).use(middleware.jwtAuth())
router.delete('/api/admin/:slug/portfolio/:id', [PortfolioController, 'destroy']).use(middleware.jwtAuth())

// Serviços — público
router.get('/api/public/:slug/servicos', [ServicosController, 'publicIndex'])

// Slots e agendamento — público (BE-6, BE-7)
router.get('/api/public/:slug/slots', [PublicSlotsController, 'index'])
router.post('/api/public/:slug/agendar', [PublicBookingsController, 'store'])
router.get('/api/public/confirmacao/:token', [PublicConfirmacaoController, 'show'])
router.post('/api/public/confirmacao/:token', [PublicConfirmacaoController, 'responder'])
router.post('/api/internal/whatsapp/incoming', [InternalWhatsappController, 'incoming'])

// Serviços — admin
router
  .get('/api/admin/:slug/servicos', [ServicosController, 'index'])
  .use(middleware.jwtAuth())

router
  .post('/api/admin/:slug/servicos', [ServicosController, 'store'])
  .use(middleware.jwtAuth())

router
  .put('/api/admin/:slug/servicos/:id', [ServicosController, 'update'])
  .use(middleware.jwtAuth())

router
  .delete('/api/admin/:slug/servicos/:id', [ServicosController, 'destroy'])
  .use(middleware.jwtAuth())

// Dashboard — admin
router
  .get('/api/admin/:slug/dashboard', [AdminDashboardController, 'show'])
  .use(middleware.jwtAuth())

// Agenda — admin (BE-9)
router
  .post('/api/admin/:slug/agenda/manual', [AdminAgendaController, 'manual'])
  .use(middleware.jwtAuth())

router
  .get('/api/admin/:slug/agenda/:id', [AdminAgendaController, 'show'])
  .use(middleware.jwtAuth())

router
  .patch('/api/admin/:slug/agenda/:id/status', [AdminAgendaController, 'updateStatus'])
  .use(middleware.jwtAuth())

router
  .get('/api/admin/:slug/agenda', [AdminAgendaController, 'index'])
  .use(middleware.jwtAuth())

router
  .get('/api/admin/:slug/slots', [AdminSlotsController, 'index'])
  .use(middleware.jwtAuth())

// Disponibilidade — admin
router
  .get('/api/admin/:slug/disponibilidade', [DisponibilidadeController, 'show'])
  .use(middleware.jwtAuth())

router
  .put('/api/admin/:slug/disponibilidade', [DisponibilidadeController, 'update'])
  .use(middleware.jwtAuth())

// WhatsApp (whatsapp-web.js via worker)
router
  .get('/api/admin/:slug/whatsapp/status', [AdminWhatsappController, 'status'])
  .use(middleware.jwtAuth())

router
  .post('/api/admin/:slug/whatsapp/conectar', [AdminWhatsappController, 'conectar'])
  .use(middleware.jwtAuth())

router
  .post('/api/admin/:slug/whatsapp/desconectar', [AdminWhatsappController, 'desconectar'])
  .use(middleware.jwtAuth())

router
  .get('/api/admin/:slug/whatsapp/mensagens', [AdminWhatsappController, 'mensagens'])
  .use(middleware.jwtAuth())

router
  .patch('/api/admin/:slug/whatsapp/confirmacao', [AdminWhatsappController, 'updateConfirmacao'])
  .use(middleware.jwtAuth())
