export type PlatformName = "Uber" | "DiDi" | "InDrive" | "Taxi" | "Picap";
export type VehicleType = "car" | "moto";
export type CountryCode = "CO" | "MX" | "PE" | "CL" | "AR" | "EC" | "ES";
export type Visibility = "circle" | "net" | "both";
export type TripStatus = "route" | "ok" | "alert";
export type VerificationStatus = "pending" | "in_review" | "approved" | "rejected";

export interface LatLng { lat: number; lng: number }
/** Lugar elegido del autocompletado o fijado con el pin. */
export interface Place extends LatLng { label: string }
/** Posición en vivo (GPS local o última guardada en Supabase). */
export interface Position extends LatLng { accuracy?: number | null; at: number }

export interface Driver {
  id: string;
  plate: string;
  name: string;
  platform: PlatformName;
  vehicle: string; // "Modelo · color"
  type: VehicleType;
  /** Conteo de calificaciones de 5★ a 1★ */
  dist: [number, number, number, number, number];
  alerts: number;
  /** Viajes compartidos en HERE con esta placa. */
  trips: number;
  since: string;
  /** Fecha de registro en HERE (ms). */
  sinceAt: number;
  lastMin: number;
  tags: Record<string, number>;
}

export interface Review {
  id: string;
  plate: string;
  driverId?: string;
  tripId?: string;
  type: "rec" | "rep";
  author: string;
  anon: boolean;
  stars: number;
  date: string;
  text: string;
  tags: string[];
  /** Foto o avatar de la autora (sin valor si es anónima o la base aún no lo expone). */
  authorAvatar?: string;
  /** La escribió la usuaria actual. */
  mine?: boolean;
  /** "hace 25 min" */
  when?: string;
}

/** Mujer que acompaña un viaje (nombre corto y su foto o avatar). */
export interface Companion { name: string; avatar?: string }

/** Acompañante con detalle, para la vista del viaje. */
export interface TripCompanion extends Companion {
  userId: string;
  verified: boolean;
  since: number;
  /** Sin nombre ni foto reales: la base aún no tiene la RPC trip_companions (respaldo). */
  placeholder?: boolean;
}

export type NotificationKind = "companion" | "trip_started" | "alert" | "arrival" | "verification" | "overdue";
export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Quién originó el aviso (nunca debe ser la destinataria). */
  actorId?: string;
  actorName?: string;
  actorAvatar?: string;
  tripId?: string;
  read: boolean;
  /** ms */
  at: number;
}

export interface NetworkTrip {
  id: string;
  who: string;
  /** Foto (URL pública) o avatar ilustrado ("here-avatar:v1:…") de la dueña del viaje. */
  whoAvatar?: string;
  whoVerified: boolean;
  /** Minutos desde que salió. */
  startedMin: number;
  /** Minutos que faltan (estimado). */
  etaMin: number;
  /** Hora estimada de llegada, "21:58". */
  arrival: string;
  /** Promedio de estrellas del conductor (null si aún no tiene testimonios). */
  rating: number | null;
  /** Primeras acompañantes (máx. 4) para el avatar stack. */
  companions: Companion[];
  from: string;
  to: string;
  platform: PlatformName;
  plate: string;
  eta: string;
  at: string;
  status: TripStatus;
  watch: number;
  progress: number; // 0..1
  left: string;
}

export interface Activity {
  id: string;
  plate: string;
  driverId: string;
  /** Nombre del conductor (si la base lo trae; si no, se busca en la lista de conductores). */
  driverName?: string;
  kind: "rec" | "rep";
  quote: string;
  /** Motivo principal (primer tag) o "Reporte" / "Recomendación". */
  tag: string;
  stars?: number;
  /** Nombre corto de la autora; null si es anónima. */
  who: string | null;
  /** Foto o avatar de la autora (null si es anónima o la base aún no lo expone). */
  whoAvatar?: string;
  /** La escribió la usuaria actual. */
  mine?: boolean;
  /** "hace 25 min" */
  when: string;
  /** ms, para ordenar. */
  at: number;
}

export type ContactRole = "main" | "backup";
export interface Contact {
  id: string;
  name: string;
  rel: string;
  phone: string;
  isHereUser?: boolean;
  /** Cuenta HERE enlazada (por celular), si la tiene. */
  userId?: string;
  autoNotify: boolean;
  role: ContactRole;
  checkin: boolean;
  nightOnly: boolean;
  battery: boolean;
  keyword: string;
  trips: number;
  alerts: number;
  responds: string;
  /** Foto o avatar ilustrado que la dueña le eligió a este contacto. */
  avatarUrl?: string;
  /** Foto de su cuenta HERE enlazada, si la tiene. */
  hereAvatarUrl?: string;
  /** Su cuenta HERE está verificada. */
  hereVerified?: boolean;
}

/** Evento del historial juntas con un contacto. */
export interface ContactEvent {
  id: string;
  kind: "start" | "arrival" | "alert" | "overdue" | "watch";
  at: number;
  tripId?: string;
  from?: string;
  to?: string;
}

export interface Trip {
  id: string;
  driverId?: string;
  plate: string;
  driverName: string;
  platform: PlatformName;
  vehicleType: VehicleType;
  from: string;
  to: string;
  /** Coordenadas de origen/destino (los viajes anteriores a los mapas no las tienen). */
  fromCoords?: LatLng;
  toCoords?: LatLng;
  visibility: Visibility;
  notify: boolean;
  link?: string;
  startedAt: number;
  /** Hora estimada de llegada (ms). 15 min después, si no confirma, se avisa a su círculo. */
  etaAt?: number;
  alert: boolean;
  /** Dueña del viaje. */
  ownerId?: string;
}

/** Último nivel de batería reportado durante un viaje (solo dueña y contactos con "Ver mi batería"). */
export interface TripBattery {
  /** 0–100 */
  level: number;
  charging: boolean;
  /** ms */
  at: number;
}

export interface UserProfile {
  name: string;
  phone: string;
  email: string;
  country: CountryCode;
  verified: boolean;
  verificationStatus: VerificationStatus;
  /** Foto (URL pública del bucket avatars) o avatar ilustrado ("here-avatar:v1:…"). */
  avatarUrl?: string;
  /** Fecha de registro en HERE (ISO). */
  memberSince?: string;
}
