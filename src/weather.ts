export type WeatherCondition = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
export interface Weather {
  temperature: number;
  condition: WeatherCondition;
  isDay: boolean;
  windSpeed: number;
  windDirection: number;
}

export function conditionForCode(code: number): WeatherCondition {
  if ([0, 1].includes(code)) return 'clear';
  if ([2, 3].includes(code)) return 'cloudy';
  if ([45, 48].includes(code)) return 'fog';
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([95, 96, 99].includes(code)) return 'storm';
  throw new Error('Unrecognized weather code.');
}

export function parseWeather(payload: unknown): Weather {
  if (typeof payload !== 'object' || payload === null || !('current' in payload) ||
      typeof payload.current !== 'object' || payload.current === null) {
    throw new Error('Missing current weather.');
  }
  const current = payload.current;
  if (!('temperature_2m' in current) || typeof current.temperature_2m !== 'number' ||
      !Number.isFinite(current.temperature_2m) ||
      !('weather_code' in current) || typeof current.weather_code !== 'number' ||
      !('is_day' in current) || (current.is_day !== 0 && current.is_day !== 1) ||
      !('wind_speed_10m' in current) || typeof current.wind_speed_10m !== 'number' ||
      !Number.isFinite(current.wind_speed_10m) || current.wind_speed_10m < 0 ||
      !('wind_direction_10m' in current) || typeof current.wind_direction_10m !== 'number' ||
      !Number.isFinite(current.wind_direction_10m) || current.wind_direction_10m < 0 || current.wind_direction_10m > 360) {
    throw new Error('Invalid current weather.');
  }
  return {
    temperature: current.temperature_2m,
    condition: conditionForCode(current.weather_code),
    isDay: current.is_day === 1,
    windSpeed: current.wind_speed_10m,
    windDirection: current.wind_direction_10m,
  };
}

const cache = new Map<string, { at: number; weather: Weather }>();
export async function fetchWeather(latitude: number, longitude: number): Promise<Weather> {
  const key = `${latitude},${longitude}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.weather;
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m',
    timezone: 'auto',
    forecast_days: '1',
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Weather service returned ${response.status}.`);
  const weather = parseWeather(await response.json());
  cache.set(key, { at: Date.now(), weather });
  return weather;
}
