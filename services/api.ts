/**
 * Capa de datos. Hoy devuelve datos de prueba; cada función muestra la consulta
 * de Supabase que la reemplazará. Las pantallas solo hablan con este archivo.
 */
import { mockActivity, mockContacts, mockDrivers, mockNetworkTrips, mockReviews } from "@/data/mockData";
import { supabase } from "@/lib/supabase";
import type { Contact, Driver, Review, Trip } from "@/lib/types";

const delay = <T,>(v: T, ms = 150) => new Promise<T>((r) => setTimeout(() => r(v), ms));

export async function fetchDrivers(): Promise<Driver[]> {
  if (supabase) {
    // const { data, error } = await supabase.from("drivers_with_stats").select("*");
  }
  return delay(mockDrivers);
}

export async function fetchReviews(plate: string): Promise<Review[]> {
  if (supabase) {
    // await supabase.from("reviews").select("*").eq("plate", plate).order("created_at", { ascending: false });
  }
  return delay(mockReviews.filter((r) => r.plate === plate));
}

export async function postReview(review: Review): Promise<Review> {
  if (supabase) {
    // await supabase.from("reviews").insert(review);
  }
  return delay(review);
}

export async function fetchNetworkTrips() {
  // Realtime: supabase.channel("trips").on("postgres_changes", { event: "*", schema: "public", table: "trips" }, cb).subscribe();
  return delay(mockNetworkTrips);
}

export async function fetchActivity() {
  return delay(mockActivity);
}

export async function fetchContacts(): Promise<Contact[]> {
  // await supabase.from("trusted_contacts").select("*").eq("owner_id", userId);
  return delay(mockContacts);
}

export async function startTripRemote(trip: Trip) {
  // await supabase.from("trips").insert({ ...trip, status: "route" });
  // + notificar al círculo con una Edge Function (WhatsApp / push)
  return delay(trip);
}

export async function sendAlert(tripId: string) {
  // await supabase.functions.invoke("send-alert", { body: { tripId } });
  return delay(tripId);
}

export async function confirmArrival(tripId: string) {
  // await supabase.from("trips").update({ status: "ok", ended_at: new Date() }).eq("id", tripId);
  return delay(tripId);
}
