import { z } from "zod";

export const airDataSchema = z.object({
  location: z.object({
    name: z.string(),
    region: z.string().nullable(),
    country: z.string().nullable(),
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string().nullable(),
  }),
  current: z.object({
    time: z.string(),
    aqi: z.number().nullable(),
    pm25: z.number().nullable(),
    pm10: z.number().nullable(),
    co: z.number().nullable().optional(),
    no2: z.number().nullable(),
    so2: z.number().nullable().optional(),
    o3: z.number().nullable(),
  }),
  hourly: z.array(
    z.object({
      time: z.string(),
      aqi: z.number().nullable(),
      pm25: z.number().nullable(),
    }),
  ),
  source: z.string(),
});

export type AirData = z.infer<typeof airDataSchema>;
