export type Barber = {
  id: string;
  name: string;
  specialty: string | null;
  active: boolean;
  sort_order: number | null;
  photo_url?: string | null;
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  duration_min: number | null;
  active: boolean;
  sort_order: number | null;
};

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';

export type Booking = {
  id: string;
  client_id: string | null;
  client_name: string | null;
  service_id: string | null;
  service_name: string | null;
  barber_id: string | null;
  booking_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM:SS
  status: BookingStatus;
  created_at: string;
};

export type Block = {
  id: string;
  barber_id: string | null; // null = todos os barbeiros
  block_date: string; // YYYY-MM-DD
  start_time: string | null; // null = dia inteiro
  reason: string | null;
  created_at: string;
};

export type Settings = {
  whatsapp_number: string;
  sunday_open: boolean;
  hero_image_url: string;
  instagram_handle: string;
  address: string;
};

export const DEFAULT_SETTINGS: Settings = {
  whatsapp_number: '',
  sunday_open: false,
  hero_image_url: '',
  instagram_handle: 'm4barbearia',
  address: '',
};
