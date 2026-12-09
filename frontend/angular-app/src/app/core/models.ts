/** API models — mirror the verified contracts in docs/frontend/API_MATRIX.md. */

export interface EventResponse {
  id: string;
  createdBy: string;
  title: string;
  description: string | null;
  /** ISO LocalDateTime, no offset: "2027-01-22T21:00:00" */
  date: string;
  status: 'DRAFT' | 'PUBLISHED';
  /** Relative API path to uploaded artwork, or null/undefined → generative poster. */
  artworkUrl?: string | null;
}

export interface SeatResponse {
  id: string;
  eventId: string;
  label: string;
  section: string;
  priceCents: number;
  status: 'AVAILABLE' | 'HELD' | 'SOLD';
}

export interface AvailabilityResponse {
  eventId: string;
  total: number;
  available: number;
  held: number;
  sold: number;
}

export type BookingStatus = 'HELD' | 'PROCESSING' | 'CONFIRMED' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'PENDING';

/** Raw Booking entity as returned by the service. customerId/inventoryHoldId are internal — never render or persist them. */
export interface Booking {
  id: string;
  customerId: string;
  eventId: string;
  inventoryHoldId: string | null;
  status: BookingStatus | string;
  totalCents: number;
  holdExpiresAt: string | null;
  createdAt: string;
  /** Seat labels captured by the backend at hold time — present on every read. */
  seats?: BookingSeat[];
}

export interface BookingSeat {
  seatId: string;
  label: string;
  priceCents: number;
}

export interface BookingItem {
  seatId: string;
  priceCents: number;
}

export interface BookingCreateRequest {
  eventId: string;
  items: BookingItem[];
}

export interface ChatRequest {
  message: string;
}

export interface ChatResponse {
  reply: string;
  sources: { number: number; source: string; section: string; url?: string }[];
}
