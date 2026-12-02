import { NextResponse } from "next/server";

// Koordinat resmi Kabupaten Pamekasan, Jawa Timur
const PAMEKASAN_LAT = -7.1568;
const PAMEKASAN_LON = 113.4746;

type WeatherIconKind = "clear" | "partly-cloudy" | "cloudy" | "fog" | "rain" | "thunder";

function mapWmoCode(code: number): { kondisi: string; icon: WeatherIconKind } {
  if (code === 0) return { kondisi: "Cerah", icon: "clear" };
  if (code === 1 || code === 2) return { kondisi: "Sebagian cerah", icon: "partly-cloudy" };
  if (code === 3) return { kondisi: "Berawan", icon: "cloudy" };
  if (code === 45 || code === 48) return { kondisi: "Berkabut", icon: "fog" };
  if (code >= 51 && code <= 67) return { kondisi: "Hujan ringan", icon: "rain" };
  if (code >= 71 && code <= 77) return { kondisi: "Berawan dingin", icon: "cloudy" };
  if (code >= 80 && code <= 82) return { kondisi: "Hujan sedang", icon: "rain" };
  if (code >= 95) return { kondisi: "Badai petir", icon: "thunder" };
  return { kondisi: "Sebagian cerah", icon: "partly-cloudy" };
}

export async function GET() {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${PAMEKASAN_LAT}&longitude=${PAMEKASAN_LON}` +
      `&current=temperature_2m,weather_code,is_day&timezone=Asia%2FJakarta`;

    const res = await fetch(url, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; is_day?: number };
    };

    const temp =
      typeof data.current?.temperature_2m === "number"
        ? Math.round(data.current.temperature_2m)
        : 30;
    const code = typeof data.current?.weather_code === "number" ? data.current.weather_code : 2;
    const mapped = mapWmoCode(code);

    return NextResponse.json({
      lokasi: "Pamekasan",
      suhu: temp,
      kondisi: mapped.kondisi,
      icon: mapped.icon,
      is_day: data.current?.is_day !== 0,
      source: "open-meteo",
    });
  } catch {
    return NextResponse.json({
      lokasi: "Pamekasan",
      suhu: 30,
      kondisi: "Sebagian cerah",
      icon: "partly-cloudy",
      is_day: true,
      source: "fallback",
    });
  }
}
