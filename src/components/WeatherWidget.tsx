import { useState, type FormEvent } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, LocateFixed, MapPin, Search, Sun, Wind, Thermometer, SunMoon, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import "@/weather-widget.css";

type Place = { name: string; admin1?: string; country?: string; latitude: number; longitude: number };
type CurrentWeather = { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; precipitation: number; weather_code: number; wind_speed_10m: number; is_day: number };
type WeatherData = { current: CurrentWeather; daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: number[] } };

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

function cToF(c: number): number { return c * 9 / 5 + 32; }
function fToC(f: number): number { return (f - 32) * 5 / 9; }

async function fetchWeather(place: Place): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(place.latitude), longitude: String(place.longitude), timezone: "auto", forecast_days: "5",
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!response.ok) throw new Error("Weather service is temporarily unavailable.");
  return response.json();
}

export default function WeatherWidget() {
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState<Place | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [units, setUnits] = useState<"C" | "F">("F");

  const loadPlace = async (nextPlace: Place) => {
    setPlace(nextPlace);
    setLoading(true);
    setError("");
    try { setWeather(await fetchWeather(nextPlace)); }
    catch (reason) { setWeather(null); setError(reason instanceof Error ? reason.message : "Unable to load forecast."); }
    finally { setLoading(false); }
  };

  const searchCity = async (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=1&language=en&format=json`);
      if (!response.ok) throw new Error("Location search is temporarily unavailable.");
      const result = await response.json();
      const match = result.results?.[0] as Place | undefined;
      if (!match) throw new Error("No matching place found. Try another city name.");
      await loadPlace(match);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to find that location.");
      setLoading(false);
    }
  };

  const useLocation = () => {
    if (!navigator.geolocation) {
      setError("Location access is not available in this browser.");
      return;
    }
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void loadPlace({ name: "Current location", latitude: coords.latitude, longitude: coords.longitude }),
      () => { setLoading(false); setError("Location permission was denied or unavailable. Search for a city instead."); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const current = weather?.current;
  const today = current ? weatherType(current.weather_code) : null;
  const tempUnit = units === "F" ? cToF : (c: number) => c;
  const tempLabel = units === "F" ? "°F" : "°C";
  const windUnit = units === "F" ? "mph" : "km/h";
  const windValue = units === "F" ? Math.round(current?.wind_speed_10m * 0.621371 || 0) : Math.round(current?.wind_speed_10m || 0);
  const precipUnit = units === "F" ? "in" : "mm";
  const precipValue = units === "F" ? (current?.precipitation || 0) * 0.0393701 : (current?.precipitation || 0);

  const now = new Date();
  const localTime = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });

  return (
    <section className="weather-card" aria-label="Weather forecast">
      <header className="weather-header">
        <div>
          <span className="weather-kicker">ENVIRONMENTAL CONDITIONS</span>
          <h2>Weather</h2>
        </div>
        <div className="weather-actions">
          <button className="weather-units" onClick={() => setUnits(u => u === "C" ? "F" : "C")}>
            {units === "F" ? "°C" : "°F"}
          </button>
          <button className="weather-locate" onClick={useLocation} disabled={loading} aria-label="Use device location">
            <LocateFixed size={15}/><span>MY LOCATION</span>
          </button>
        </div>
      </header>
      <form className="weather-search" onSubmit={searchCity}>
        <Search size={15}/>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a city or town" aria-label="Search a city or town" />
        <button type="submit" disabled={loading || !query.trim()}>SEARCH</button>
      </form>
      {error && <p className="weather-error" role="status">{error}</p>}
      {!weather && !loading && !error && <div className="weather-empty"><MapPin size={17}/>Choose a location to see live conditions and a 5-day forecast.</div>}
      {loading && <div className="weather-empty"><span className="weather-spinner"/>Fetching the latest forecast…</div>}
      {weather && current && today && <>
        <div className="weather-current">
          <div className="weather-current-main">
            <div className="weather-condition-icon"><today.Icon size={34} strokeWidth={1.5}/></div>
            <div>
              <div className="weather-location"><MapPin size={12}/>{place?.name}{place?.admin1 ? `, ${place.admin1}` : ""}{place?.country ? `, ${place.country}` : ""}</div>
              <div className="weather-temp-row">
                <strong>{Math.round(tempUnit(current.temperature_2m))}{tempLabel}</strong>
                <span>{today.label}</span>
              </div>
              <div className="weather-feels">FEELS LIKE <b>{Math.round(tempUnit(current.apparent_temperature))}{tempLabel}</b></div>
            </div>
          </div>
          <div className="weather-metrics">
            <div><Thermometer size={14}/><span>TEMP</span><b>{Math.round(tempUnit(current.temperature_2m))}{tempLabel}</b></div>
            <div><Droplets size={14}/><span>HUMIDITY</span><b>{current.relative_humidity_2m}%</b></div>
            <div><Wind size={14}/><span>WIND</span><b>{windValue} {windUnit}</b></div>
            <div><CloudRain size={14}/><span>PRECIP.</span><b>{precipValue.toFixed(2)} {precipUnit}</b></div>
          </div>
          <div className="weather-time"><Clock size={13}/> LOCAL TIME: <b>{localTime}</b></div>
        </div>
        <div className="forecast-heading">5-DAY FORECAST <span>LOCAL TIME</span></div>
        <div className="forecast-days">{weather.daily.time.map((date, index) => {
          const day = weatherType(weather.daily.weather_code[index]);
          const Icon = day.Icon;
          const weekday = index === 0 ? "TODAY" : new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(`${date}T12:00:00`)).toUpperCase();
          return <div className="forecast-day" key={date}><span>{weekday}</span><Icon size={17}/><b>{Math.round(tempUnit(weather.daily.temperature_2m_max[index]))}{tempLabel} <i>{Math.round(tempUnit(weather.daily.temperature_2m_min[index]))}{tempLabel}</i></b><small>{weather.daily.precipitation_probability_max[index]}%</small></div>;
        })}</div>
        <div className="weather-source">LIVE DATA · OPEN-METEO</div>
      </>}
    </section>
  );
}
