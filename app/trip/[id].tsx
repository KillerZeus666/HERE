import { useLocalSearchParams } from "expo-router";
import { TripDetail } from "@/components/trips";

/**
 * Seguimiento de un viaje: el propio ("Tu viaje en curso") o el de otra usuaria ("Viaje de …").
 * La posición solo llega si eres la dueña, de su círculo o la acompañas (RLS de trip_positions / trip_locations).
 */
export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id ? <TripDetail id={id} /> : null;
}
