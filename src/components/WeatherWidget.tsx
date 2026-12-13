import { useEffect, useRef, useState, type FormEvent } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, LocateFixed, MapPin, Search, Sun, Wind, Thermometer, Clock, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import "@/weather-widget.css";

type Place = { name: string; admin1?: string; country?: string; latitude: number; longitude: number };
type CurrentWeather = { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; precipitation: number; weather_code: number; wind_speed_10m: number; is_day: number; time: string };
type WeatherData = { timezone: string; current: CurrentWeather; daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: number[] } };

function weatherType(code: number): { label: string; Icon: LucideIcon } {
  if (code === 0) return { label: "Clear sky", Icon: Sun };
  if (code <= 2) return { label: "Partly cloudy", Icon: CloudSun };
  if (code === 3) return { label: "Overcast", Icon: Cloud };
  if (code <= 48) return { label: "Foggy", Icon: CloudFog };
  if (code <= 57) return { label: "Drizzle", Icon: CloudDrizzle };
  if (code <= 67) return { label: "Rain", Icon: CloudRain };
  if (code <= 77) return { label: "Snow", Icon: CloudSnow };
  if (code <= 82) return { label: "Showers", Icon: CloudRain };
  if (code <= 86) return { label: "Snow showers", Icon: CloudSnow };
  if (code >= 95) return { label: "Thunderstorm", Icon: CloudLightning };
  return { label: "Showers", Icon: CloudRain };
}

async function fetchWeather(place: Place, units: "C" | "F"): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    timezone: "auto",
    forecast_days: "5",
    temperature_unit: units === "F" ? "fahrenheit" : "celsius",
    wind_speed_unit: units === "F" ? "mph" : "kmh",
    precipitation_unit: units === "F" ? "inch" : "mm",
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Weather service is temporarily unavailable.");
  return response.json();
}

function displayLocation(place: Place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(", ");
}

function formatLocalTime(value: string) {
  const match = value.match(/T(\d{2}):(\d{2})/);
  if (!match) return value;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}

export default function WeatherWidget() {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Place[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [units, setUnits] = useState<"C" | "F">("F");
  const requestId = useRef(0);

  const loadPlace = async (nextPlace: Place, nextUnits = units) => {
    const id = ++requestId.current;
    setPlace(nextPlace);
    setMatches([]);
    setWeather(null);
    setLoading(true);
    setError("");
    try {
      const result = await fetchWeather(nextPlace, nextUnits);
      if (requestId.current === id) setWeather(result);
    } catch (reason) {
      if (requestId.current === id) setError(reason instanceof Error ? reason.message : "Unable to load forecast.");
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  };

  useEffect(() => {
    if (!place) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const updated = await fetchWeather(place, units);
        if (!cancelled) setWeather(updated);
      } catch {
        if (!cancelled) setError("Refresh failed; showing the last available forecast.");
      }
    };
    const timer = window.setInterval(refresh, 15 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [place, units]);

  const searchCity = async (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    requestId.current++;
    setSearching(true);
    setLoading(false);
    setPlace(null);
    setWeather(null);
    setError("");
    setMatches([]);
    try {
      const params = new URLSearchParams({ name: query.trim(), count: "10", language: "en", format: "json" });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
      if (!response.ok) throw new Error("Location search is temporarily unavailable.");
      const result = await response.json();
      const places = (result.results || []) as Place[];
      if (!places.length) throw new Error("No matching place found. Check the spelling or add a region.");
      setMatches(places);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to find that location.");
    } finally { setSearching(false); }
  };

  const useLocation = () => {
    if (!navigator.geolocation) {
      setError("Location access is not available in this browser.");
      return;
    }
    requestId.current++;
    setPlace(null);
    setWeather(null);
    setMatches([]);
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void loadPlace({ name: `Nearby · ${coords.latitude.toFixed(2)}, ${coords.longitude.toFixed(2)}`, latitude: coords.latitude, longitude: coords.longitude }),
      () => { setLoading(false); setError("Location permission was denied or unavailable. Search for a city instead."); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const changeUnits = async () => {
    const next = units === "F" ? "C" : "F";
    setUnits(next);
    if (place) await loadPlace(place, next);
  };

  const current = weather?.current;
  const today = current ? weatherType(current.weather_code) : null;
  const localTime = weather && current ? formatLocalTime(current.time) : "";

  return (
    <section className="weather-card" aria-label="Weather forecast">
      <header className="weather-header">
        <div><span className="weather-kicker">ENVIRONMENTAL CONDITIONS</span><h2>Weather</h2></div>
        <div className="weather-actions">
          <button className="weather-units" onClick={() => void changeUnits()} disabled={loading}>{units === "F" ? "°C" : "°F"}</button>
          <button className="weather-locate" onClick={useLocation} disabled={loading}><LocateFixed size={15}/><span>MY LOCATION</span></button>
          {place && <button className="weather-refresh" onClick={() => void loadPlace(place)} disabled={loading} aria-label="Refresh forecast"><RefreshCw size={15}/></button>}
        </div>
      </header>
      <form className="weather-search" onSubmit={searchCity}>
        <Search size={15}/>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search city, state, or country" aria-label="Search city, state, or country" />
        <button type="submit" disabled={searching || loading || !query.trim()}>{searching ? "FINDING…" : "SEARCH"}</button>
      </form>
      {matches.length > 0 && <div className="weather-matches" aria-label="Location search results">
        <span>CHOOSE THE CORRECT LOCATION</span>
        {matches.map((match, index) => <button key={`${match.latitude}-${match.longitude}-${index}`} onClick={() => void loadPlace(match)}>{displayLocation(match)}<small>{match.latitude.toFixed(2)}, {match.longitude.toFixed(2)}</small></button>)}
      </div>}
      {error && <p className="weather-error" role="status">{error}</p>}
      {!weather && !loading && !error && matches.length === 0 && <div className="weather-empty"><MapPin size={17}/>Search for your city or use your device location to see current conditions and a 5-day forecast.</div>}
      {searching && <div className="weather-empty"><span className="weather-spinner"/>Finding matching locations…</div>}
      {loading && <div className="weather-empty"><span className="weather-spinner"/>Fetching the latest forecast…</div>}
      {weather && current && today && <>
        <div className="weather-current">
          <div className="weather-current-main">
            <div className="weather-condition-icon"><today.Icon size={34} strokeWidth={1.5}/></div>
            <div>
              <div className="weather-location"><MapPin size={12}/>{place ? displayLocation(place) : ""}</div>
              <div className="weather-temp-row"><strong>{Math.round(current.temperature_2m)}°{units}</strong><span>{today.label}</span></div>
              <div className="weather-feels">FEELS LIKE <b>{Math.round(current.apparent_temperature)}°{units}</b></div>
            </div>
          </div>
          <div className="weather-metrics">
            <div><Thermometer size={14}/><span>TEMP</span><b>{Math.round(current.temperature_2m)}°{units}</b></div>
            <div><Droplets size={14}/><span>HUMIDITY</span><b>{current.relative_humidity_2m}%</b></div>
            <div><Wind size={14}/><span>WIND</span><b>{Math.round(current.wind_speed_10m)} {units === "F" ? "mph" : "km/h"}</b></div>
            <div><CloudRain size={14}/><span>PRECIP.</span><b>{current.precipitation.toFixed(2)} {units === "F" ? "in" : "mm"}</b></div>
          </div>
          <div className="weather-time"><Clock size={13}/> LOCAL TIME: <b>{localTime}</b><span>· UPDATED {current.time.replace("T", " ")}</span></div>
        </div>
        <div className="forecast-heading">5-DAY FORECAST <span>LOCAL TIME</span></div>
        <div className="forecast-days">{weather.daily.time.map((date, index) => {
          const day = weatherType(weather.daily.weather_code[index]);
          const Icon = day.Icon;
          const weekday = index === 0 ? "TODAY" : new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: weather.timezone }).format(new Date(`${date}T12:00:00Z`)).toUpperCase();
          return <div className="forecast-day" key={date}><span>{weekday}</span><Icon size={17}/><b>{Math.round(weather.daily.temperature_2m_max[index])}°{units} <i>{Math.round(weather.daily.temperature_2m_min[index])}°{units}</i></b><small>{weather.daily.precipitation_probability_max[index]}%</small></div>;
        })}</div>
        <div className="weather-source">LIVE DATA · OPEN-METEO</div>
      </>}
    </section>
  );
}
