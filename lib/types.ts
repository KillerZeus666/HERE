export type PlatformName = "Uber" | "DiDi" | "InDrive" | "Taxi" | "Picap";
export type VehicleType = "car" | "moto";
export type CountryCode = "CO" | "MX" | "PE" | "CL" | "AR" | "EC" | "ES";
export type Visibility = "circle" | "net" | "both";
export type TripStatus = "route" | "ok" | "alert";
export type VerificationStatus = "pending" | "in_review" | "approved" | "rejected";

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
  since: string;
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
}

export interface NetworkTrip {
  id: string;
  who: string;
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
  kind: "rec" | "rep";
  quote: string;
  tag: string;
  stars?: number;
  who: string | null;
  when: string;
}

export type ContactRole = "main" | "backup";
export interface Contact {
  id: string;
  name: string;
  rel: string;
  phone: string;
  isHereUser?: boolean;
  autoNotify: boolean;
  role: ContactRole;
  checkin: boolean;
  nightOnly: boolean;
  battery: boolean;
  keyword: string;
  trips: number;
  alerts: number;
  responds: string;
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
  visibility: Visibility;
  notify: boolean;
  link?: string;
  startedAt: number;
  alert: boolean;
}

export interface UserProfile {
  name: string;
  phone: string;
  email: string;
  country: CountryCode;
  verified: boolean;
  verificationStatus: VerificationStatus;
  photoUri?: string;
}
