// Support / Ticket Type Definitions

import type { PaginationMeta } from './api'

/** Customer information attached to a support ticket */
export interface SupportTicketCustomer {
  id: string
  name: string
  email: string
  phoneNumber: string
}

/** Support ticket returned by /support/admin/tickets */
export interface SupportTicket {
  id: string
  ticketNumber: number
  ticketId: string
  subject: string
  category: SupportTicketCategory
  priority: SupportTicketPriority
  status: SupportTicketStatus
  createdAt: string | null
  updatedAt: string | null
  resolvedAt: string | null
  closedAt: string | null
  customer: SupportTicketCustomer
}

/** Support ticket status values accepted by the API */
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

/** Support ticket priority values accepted by the API */
export type SupportTicketPriority = 'low' | 'medium' | 'high' | 'urgent'

/** Support ticket category values accepted by the API */
export type SupportTicketCategory =
  | 'missed_pickup'
  | 'billing'
  | 'service_request'
  | 'equipment_issue'
  | 'schedule_change'
  | 'staff_misconduct'
  | 'financial_misconduct'
  | 'other'

/** Category option returned by /support/categories */
export interface SupportCategoryOption {
  value: SupportTicketCategory
  label: string
}

/** High-level support metrics returned by /support/admin/tickets/stats */
export interface TicketStats {
  openTickets: number
  inProgressTickets: number
  resolvedToday: number
  avgResponseHours: number
}

/** Pagination metadata returned by list endpoints — re-exported from shared api types */
export type { PaginationMeta } from './api'

/** Message within a support ticket conversation */
export interface SupportTicketMessage {
  id: string
  ticketId: string
  authorId: string
  authorType: 'customer' | 'staff' | string
  authorName: string
  message: string
  createdAt: string | null
}

/** Full ticket detail returned by /support/admin/tickets/{id} */
export interface SupportTicketDetail extends SupportTicket {
  messages: SupportTicketMessage[]
}

/** Paginated list response for /support/admin/tickets */
export type TicketListResponse = import('./api').PaginatedDataResponse<SupportTicket>
