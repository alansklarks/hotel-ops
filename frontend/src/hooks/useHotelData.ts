import { useQuery } from '@tanstack/react-query';
import { api, type Floor, type Guest, type Hotel, type Room, type RoomType } from '@/lib/api';

export function useHotel() {
  return useQuery({ queryKey: ['hotel'], queryFn: () => api.get<Hotel>('/hotel') });
}
export function useFloors() {
  return useQuery({ queryKey: ['floors'], queryFn: () => api.get<Floor[]>('/floors') });
}
export function useRoomTypes() {
  return useQuery({ queryKey: ['room-types'], queryFn: () => api.get<RoomType[]>('/room-types') });
}
export function useRooms(params = '') {
  return useQuery({ queryKey: ['rooms', params], queryFn: () => api.get<Room[]>(`/rooms${params}`) });
}
export function useGuests(q = '') {
  return useQuery({
    queryKey: ['guests', q],
    queryFn: () => api.get<Guest[]>(`/guests${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  });
}
