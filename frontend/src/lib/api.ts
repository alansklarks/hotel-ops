import { useAuthStore } from '@/store/auth';

const BASE = '/api/v1';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = useAuthStore.getState().token;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!res.ok) {
    const msg = (data as { message?: string })?.message ?? `Request failed (${res.status})`;
    if (res.status === 401) useAuthStore.getState().clear();
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  delete: <T>(path: string) => request<T>('DELETE', path),
};

export async function downloadAuthFile(path: string, filename: string): Promise<void> {
  const token = useAuthStore.getState().token;
  const res = await fetch(`${BASE}${path}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) throw new ApiError(res.status, `Download failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- API types (mirror backend DTOs) ----------

export interface Hotel { id: number; name: string; address?: string; phone?: string; email?: string; timezone: string; currency: string; taxRate: number; }
export interface Floor { id: number; hotelId: number; name: string; sortOrder: number; }
export interface RoomType { id: number; hotelId: number; name: string; code?: string; description?: string; maxOccupancy: number; baseRate: number; amenities?: string; }
export interface Room { id: number; hotelId: number; floorId?: number; floorName?: string; roomTypeId?: number; roomTypeName?: string; roomNumber: string; name?: string; maxOccupancy: number; bedConfig?: string; description?: string; amenities?: string; baseRate: number; status: string; storedStatus: string; housekeepingStatus: string; outOfService: boolean; archived: boolean; }
export interface Guest { id: number; firstName: string; lastName: string; email?: string; phone?: string; country?: string; address?: string; idDocumentType?: string; idDocumentNumber?: string; dateOfBirth?: string; notes?: string; preferences?: string; reservationCount: number; returningGuest: boolean; }
export interface Reservation { id: number; guestId: number; guestName: string; roomIds: number[]; roomNumbers: string[]; checkInDate: string; checkOutDate: string; adults: number; children: number; nights: number; ratePerNight: number; discount: number; taxAmount: number; totalAmount: number; depositAmount: number; paidAmount: number; outstandingAmount: number; currency: string; status: string; paymentStatus: string; bookingSource?: string; specialRequests?: string; internalNotes?: string; }
export interface Stay { id: number; reservationId?: number; guestId: number; guestName: string; roomId: number; roomNumber: string; actualCheckIn: string; expectedCheckOut: string; actualCheckOut?: string; occupants: number; extraCharges: number; finalAmount?: number; outstandingBalance?: number; status: string; }
export interface HousekeepingTask { id: number; roomId: number; roomNumber: string; stayId?: number; employeeId?: number; assignedTo?: string; taskType: string; priority: string; status: string; inspectionResult?: string; notes?: string; createdAt: string; startedAt?: string; completedAt?: string; inspectedAt?: string; }
export interface MaintenanceTask { id: number; roomId?: number; roomNumber?: string; employeeId?: number; assignedTo?: string; title: string; description?: string; priority: string; status: string; cost: number; notes?: string; createdAt: string; }
export interface Payment { id: number; reservationId?: number; stayId?: number; guestId?: number; amount: number; currency: string; method: string; type: string; status: string; reference?: string; receivedAt: string; }
export interface InvoiceItem { description: string; quantity: number; unitPrice: number; amount: number; }
export interface Invoice { id: number; invoiceNumber: string; reservationId?: number; stayId?: number; guestId?: number; guestName?: string; status: string; currency: string; subtotal: number; taxAmount: number; discount: number; totalAmount: number; issuedAt: string; items: InvoiceItem[]; }
export interface Employee { id: number; firstName: string; lastName: string; email?: string; phone?: string; role?: string; active: boolean; }
export interface AppUser { id: number; username: string; email?: string; displayName?: string; role: string; enabled: boolean; startupPage?: string; }
export interface DashboardSummary { totalRooms: number; availableRooms: number; occupiedRooms: number; reservedRooms: number; dirtyRooms: number; cleaningRooms: number; maintenanceRooms: number; outOfServiceRooms: number; roomsRequiringCleaning: number; arrivalsToday: number; departuresToday: number; occupancyPercent: number; outstandingPayments: number; revenueToday: number; housekeepingWorkload: number; upcomingReservations: Array<{ reservationId: number; guestName: string; roomNumber?: string; checkIn: string; checkOut: string; status: string }>; currency: string; }
