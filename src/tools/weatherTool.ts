import { tool } from "@langchain/core/tools";
import { z } from "zod";
import 'dotenv/config'
const WEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;

export const getWeatherTool = tool(
  async ({ location, units = "metric", includeForecast = false }) => {
    if (!WEATHER_API_KEY) {
      return "Error: OPENWEATHER_API_KEY environment variable is not set.";
    }

    try {
      // 1. Geocode the location to lat/lon
      const geoRes = await fetch(
        `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(location)}&limit=1&appid=${WEATHER_API_KEY}`
      );
      if (!geoRes.ok) {
        return `Error geocoding location "${location}" (HTTP ${geoRes.status}).`;
      }
      const geoData = (await geoRes.json()) as Array<{
        name: string;
        country: string;
        state?: string;
        lat: number;
        lon: number;
      }>;

      if (!geoData.length) {
        return `Location "${location}" not found. Ask the user to clarify the city and country.`;
      }

      const { lat, lon, name, state, country } = geoData[0];
      const placeLabel = [name, state, country].filter(Boolean).join(", ");
      const tempUnit = units === "imperial" ? "°F" : "°C";
      const speedUnit = units === "imperial" ? "mph" : "m/s";

      // 2. Fetch current weather
      const currentRes = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=${units}`
      );
      if (!currentRes.ok) {
        return `Error fetching current weather for ${placeLabel} (HTTP ${currentRes.status}).`;
      }
      const current = await currentRes.json();

      const result: Record<string, unknown> = {
        location: placeLabel,
        coordinates: { lat, lon },
        current: {
          temperature: `${current.main.temp}${tempUnit}`,
          feelsLike: `${current.main.feels_like}${tempUnit}`,
          humidity: `${current.main.humidity}%`,
          conditions: current.weather?.[0]?.description ?? "unknown",
          windSpeed: `${current.wind.speed} ${speedUnit}`,
          cloudiness: `${current.clouds?.all ?? 0}%`,
        },
      };

      // 3. Optionally fetch 5-day / 3-hour forecast
      if (includeForecast) {
        const forecastRes = await fetch(
          `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=${units}`
        );
        if (forecastRes.ok) {
          const forecast = await forecastRes.json();
          // Keep next 8 intervals (~24h) + daily snapshots to avoid bloating context
          result.forecast = forecast.list.slice(0, 16).map((item: any) => ({
            time: item.dt_txt,
            temp: `${item.main.temp}${tempUnit}`,
            conditions: item.weather?.[0]?.description ?? "unknown",
            precipitationProb: `${Math.round((item.pop ?? 0) * 100)}%`,
            windSpeed: `${item.wind.speed} ${speedUnit}`,
          }));
        }
      }

      return JSON.stringify(result);
    } catch (err) {
      return `Unexpected error fetching weather: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
  {
    name: "get_weather",
    description:
      "Fetches live current weather and optional short-term forecast for a city or location using OpenWeatherMap.",
    schema: z.object({
      location: z
        .string()
        .describe(
          "City name, optionally with state and ISO country code (e.g., 'Hyderabad, IN' or 'Austin, TX, US')."
        ),
      units: z
        .enum(["metric", "imperial"])
        .optional()
        .default("metric")
        .describe("Temperature/speed units: 'metric' (°C, m/s) or 'imperial' (°F, mph)."),
      includeForecast: z
        .boolean()
        .optional()
        .default(false)
        .describe("Set to true if the user asks about upcoming weather, rain chances, or later today/tomorrow."),
    }),
  }
);