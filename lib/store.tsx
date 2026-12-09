import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { mockContacts, mockDrivers, mockReviews, mockUser } from "@/data/mockData";
import type { Contact, CountryCode, Driver, Review, Trip, UserProfile } from "./types";
import * as api from "@/services/api";

interface AppState {
  signedIn: boolean;
  user: UserProfile;
  drivers: Driver[];
  reviews: Review[];
  contacts: Contact[];
  trip: Trip | null;
  watching: string[];
  signIn: () => void;
  signOut: () => void;
  setCountry: (c: CountryCode) => void;
  updateUser: (u: Partial<UserProfile>) => void;
  startTrip: (t: Omit<Trip, "id" | "startedAt" | "alert">) => void;
  setAlert: (on: boolean) => void;
  endTrip: () => Trip | null;
  addReview: (r: Omit<Review, "id" | "date">) => void;
  addContact: (c: Pick<Contact, "name" | "rel" | "phone">) => void;
  updateContact: (id: string, patch: Partial<Contact>) => void;
  removeContact: (id: string) => void;
  toggleWatch: (tripId: string) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  const [user, setUser] = useState<UserProfile>(mockUser);
  const [drivers, setDrivers] = useState<Driver[]>(mockDrivers);
  const [reviews, setReviews] = useState<Review[]>(mockReviews);
  const [contacts, setContacts] = useState<Contact[]>(mockContacts);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [watching, setWatching] = useState<string[]>([]);

  const startTrip: AppState["startTrip"] = useCallback((t) => {
    const full: Trip = { ...t, id: String(Date.now()), startedAt: Date.now(), alert: false };
    setDrivers((ds) =>
      ds.some((d) => d.plate === t.plate)
        ? ds
        : [...ds, { plate: t.plate, name: t.driverName || "Sin nombre", platform: t.platform, vehicle: t.vehicleType === "moto" ? "Moto sin registrar" : "Vehículo sin registrar", type: t.vehicleType, dist: [0, 0, 0, 0, 0], alerts: 0, since: "dic 2026", lastMin: 0, tags: {} }],
    );
    if (t.notify) setContacts((cs) => cs.map((c) => (c.autoNotify ? { ...c, trips: c.trips + 1 } : c)));
    setTrip(full);
    void api.startTripRemote(full);
  }, []);

  const setAlert = useCallback((on: boolean) => {
    setTrip((t) => (t ? { ...t, alert: on } : t));
    if (on) {
      setContacts((cs) => cs.map((c) => (c.autoNotify || c.role === "main" ? { ...c, alerts: c.alerts + 1 } : c)));
      setTrip((t) => { if (t) void api.sendAlert(t.id); return t; });
    }
  }, []);

  const endTrip = useCallback(() => {
    const t = trip;
    if (t) void api.confirmArrival(t.id);
    setTrip(null);
    return t;
  }, [trip]);

  const addReview: AppState["addReview"] = useCallback((r) => {
    const full: Review = { ...r, id: String(Date.now()), date: "Ahora" };
    setReviews((rs) => [full, ...rs]);
    setDrivers((ds) => ds.map((d) => {
      if (d.plate !== r.plate) return d;
      const dist = [...d.dist] as Driver["dist"];
      if (r.stars) dist[5 - r.stars]++;
      const tags = { ...d.tags };
      r.tags.forEach((tg) => { tags[tg] = (tags[tg] ?? 0) + 1; });
      return { ...d, dist, tags, alerts: d.alerts + (r.type === "rep" ? 1 : 0), lastMin: 0 };
    }));
    void api.postReview(full);
  }, []);

  const value = useMemo<AppState>(() => ({
    signedIn, user, drivers, reviews, contacts, trip, watching,
    signIn: () => setSignedIn(true),
    signOut: () => { setSignedIn(false); setTrip(null); },
    setCountry: (c) => setUser((u) => ({ ...u, country: c })),
    updateUser: (p) => setUser((u) => ({ ...u, ...p })),
    startTrip, setAlert, endTrip, addReview,
    addContact: (c) => setContacts((cs) => [...cs, { ...c, id: String(Date.now()), autoNotify: true, role: "backup", checkin: true, nightOnly: false, battery: false, keyword: "", trips: 0, alerts: 0, responds: "—" }]),
    updateContact: (id, patch) => setContacts((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c))),
    removeContact: (id) => setContacts((cs) => cs.filter((c) => c.id !== id)),
    toggleWatch: (id) => setWatching((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id])),
  }), [signedIn, user, drivers, reviews, contacts, trip, watching, startTrip, setAlert, endTrip, addReview]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp debe usarse dentro de <AppProvider>");
  return v;
}
