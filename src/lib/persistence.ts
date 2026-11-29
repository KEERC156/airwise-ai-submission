"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { CommuteMode, LifestylePreferences } from "./domain";

export type ImpactEntry = {
  id: string;
  date: string;
  distanceKm: number;
  mode: CommuteMode;
  emissionsKg: number;
};

export type LocalSnapshot = {
  preferences: LifestylePreferences;
  completionDate: string;
  completedActionIds: string[];
  impactRecords: ImpactEntry[];
};

export type PersistenceConnection = {
  client: SupabaseClient;
  userId: string;
};

const preferencesSchema = z.object({
  sensitivity: z.enum(["general", "sensitive"]),
  routine: z.enum(["commute", "exercise", "indoors"]),
});

const impactSchema = z.object({
  id: z.string(),
  date: z.string(),
  distanceKm: z.number().nonnegative(),
  mode: z.enum(["car", "bus", "metro", "cycling", "walking"]),
  emissionsKg: z.number().nonnegative(),
});

const localSnapshotSchema = z.object({
  preferences: preferencesSchema,
  completionDate: z.string(),
  completedActionIds: z.array(z.string()),
  impactRecords: z.array(impactSchema),
});

const storageKey = "airwise-ai-guest-state";

let supabaseClient: SupabaseClient | null = null;
let connectionPromise: Promise<PersistenceConnection> | null = null;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function readLocalSnapshot(): LocalSnapshot {
  const saved = window.localStorage.getItem(storageKey);
  if (!saved) {
    return {
      preferences: { sensitivity: "general", routine: "commute" },
      completionDate: today(),
      completedActionIds: [],
      impactRecords: [],
    };
  }

  let savedJson: unknown;
  try {
    savedJson = JSON.parse(saved);
  } catch {
    window.localStorage.removeItem(storageKey);
    return {
      preferences: { sensitivity: "general", routine: "commute" },
      completionDate: today(),
      completedActionIds: [],
      impactRecords: [],
    };
  }

  const parsed = localSnapshotSchema.safeParse(savedJson);
  if (!parsed.success) {
    window.localStorage.removeItem(storageKey);
    return {
      preferences: { sensitivity: "general", routine: "commute" },
      completionDate: today(),
      completedActionIds: [],
      impactRecords: [],
    };
  }

  return {
    ...parsed.data,
    completedActionIds:
      parsed.data.completionDate === today()
        ? parsed.data.completedActionIds
        : [],
    completionDate: today(),
  };
}

function writeLocalSnapshot(snapshot: LocalSnapshot): void {
  window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
}

function getSupabaseConnection(
  url: string,
  key: string,
): Promise<PersistenceConnection> {
  if (!connectionPromise) {
    const client = supabaseClient ?? createClient(url, key, {
      auth: { autoRefreshToken: true, persistSession: true },
    });
    supabaseClient = client;

    connectionPromise = (async () => {
      const sessionResult = await client.auth.getSession();
      if (sessionResult.error) throw sessionResult.error;

      let userId = sessionResult.data.session?.user.id;
      if (!userId) {
        const signInResult = await client.auth.signInAnonymously();
        if (signInResult.error) throw signInResult.error;
        userId = signInResult.data.user?.id;
      }
      if (!userId) throw new Error("Supabase did not return an authenticated user.");

      return { client, userId };
    })().catch((error: unknown) => {
      connectionPromise = null;
      throw error;
    });
  }

  return connectionPromise;
}

export async function initializePersistence(): Promise<{
  snapshot: LocalSnapshot;
  connection: PersistenceConnection | null;
}> {
  const localSnapshot = readLocalSnapshot();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return { snapshot: localSnapshot, connection: null };
  }

  const connection = await getSupabaseConnection(url, key);
  const { client, userId } = connection;

  const [preferencesResult, actionsResult, impactsResult] = await Promise.all([
    client
      .from("user_preferences")
      .select("sensitivity, routine")
      .eq("user_id", userId)
      .maybeSingle(),
    client
      .from("completed_actions")
      .select("action_id")
      .eq("user_id", userId)
      .eq("completed_on", today())
      .eq("is_completed", true),
    client
      .from("impact_records")
      .select("id, trip_date, distance_km, mode, co2e_kg")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (preferencesResult.error) throw preferencesResult.error;
  if (actionsResult.error) throw actionsResult.error;
  if (impactsResult.error) throw impactsResult.error;

  const remotePreferences = preferencesResult.data
    ? preferencesSchema.safeParse(preferencesResult.data)
    : null;
  if (remotePreferences && !remotePreferences.success) {
    throw new Error("Supabase returned invalid saved preferences.");
  }

  const remoteImpacts = z
    .array(
      z.object({
        id: z.string(),
        trip_date: z.string(),
        distance_km: z.number(),
        mode: impactSchema.shape.mode,
        co2e_kg: z.number(),
      }),
    )
    .safeParse(impactsResult.data ?? []);
  if (!remoteImpacts.success) {
    throw new Error("Supabase returned invalid impact records.");
  }

  const snapshot: LocalSnapshot = {
    preferences: remotePreferences?.success
      ? remotePreferences.data
      : localSnapshot.preferences,
    completionDate: today(),
    completedActionIds: (actionsResult.data ?? []).map((action) => action.action_id),
    impactRecords: remoteImpacts.data.map((record) => ({
      id: record.id,
      date: record.trip_date,
      distanceKm: record.distance_km,
      mode: record.mode,
      emissionsKg: record.co2e_kg,
    })),
  };
  writeLocalSnapshot(snapshot);
  return { snapshot, connection };
}

export async function savePreferences(
  snapshot: LocalSnapshot,
  preferences: LifestylePreferences,
  connection: PersistenceConnection | null,
): Promise<LocalSnapshot> {
  const updated = { ...snapshot, preferences };

  if (connection) {
    const { error } = await connection.client.from("user_preferences").upsert({
      user_id: connection.userId,
      sensitivity: preferences.sensitivity,
      routine: preferences.routine,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  }

  writeLocalSnapshot(updated);
  return updated;
}

export async function saveActionCompletion(
  snapshot: LocalSnapshot,
  actionId: string,
  completed: boolean,
  connection: PersistenceConnection | null,
): Promise<LocalSnapshot> {
  const completedActionIds = completed
    ? [...new Set([...snapshot.completedActionIds, actionId])]
    : snapshot.completedActionIds.filter((id) => id !== actionId);
  const updated = {
    ...snapshot,
    completionDate: today(),
    completedActionIds,
  };

  if (connection) {
    const { error } = await connection.client.from("completed_actions").upsert(
      {
        user_id: connection.userId,
        action_id: actionId,
        completed_on: today(),
        is_completed: completed,
      },
      { onConflict: "user_id,action_id,completed_on" },
    );
    if (error) throw error;
  }

  writeLocalSnapshot(updated);
  return updated;
}

export async function saveImpactRecord(
  snapshot: LocalSnapshot,
  record: Omit<ImpactEntry, "id">,
  connection: PersistenceConnection | null,
): Promise<{ snapshot: LocalSnapshot; record: ImpactEntry }> {
  let impactRecord = { ...record, id: crypto.randomUUID() };

  if (connection) {
    const { data, error } = await connection.client
      .from("impact_records")
      .insert({
        user_id: connection.userId,
        trip_date: record.date,
        distance_km: record.distanceKm,
        mode: record.mode,
        co2e_kg: record.emissionsKg,
      })
      .select("id")
      .single();
    if (error) throw error;
    impactRecord = { ...record, id: data.id };
  }

  const updated = {
    ...snapshot,
    impactRecords: [impactRecord, ...snapshot.impactRecords].slice(0, 20),
  };

  writeLocalSnapshot(updated);
  return { snapshot: updated, record: impactRecord };
}

export async function deleteImpactRecord(
  snapshot: LocalSnapshot,
  recordId: string,
  connection: PersistenceConnection | null,
): Promise<LocalSnapshot> {
  if (connection) {
    const { data, error } = await connection.client
      .from("impact_records")
      .delete({ count: "exact" })
      .eq("id", recordId)
      .eq("user_id", connection.userId)
      .select("id");
    if (error) throw error;
    if (data.length !== 1) {
      throw new Error("The saved trip was not found or could not be removed.");
    }
  }

  const updated = {
    ...snapshot,
    impactRecords: snapshot.impactRecords.filter(({ id }) => id !== recordId),
  };
  writeLocalSnapshot(updated);
  return updated;
}
