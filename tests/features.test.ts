import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setLocale, t, funnyMessage, messageKeys } from '../src/i18n.ts';
import { parseWeather, conditionForCode } from '../src/weather.ts';

test('Czech translates every message, interpolates score data, and has varied local jokes', () => {
  setLocale('cs');
  for (const key of messageKeys) assert.ok(t(key).length > 0, `Missing ${key}`);
  assert.equal(t('catTagged', { points: 200 }), 'Kočka je v šoku! +200');
  assert.equal(t('start'), 'Jdeme na rošťárny');
  const jokes = new Set(Array.from({ length: 18 }, (_, i) => funnyMessage('combo', i)));
  assert.equal(jokes.size, 18);
  assert.ok(funnyMessage('poop', 0).includes('NADĚLENÍ'));
  assert.notEqual(funnyMessage('can', 0), funnyMessage('poop', 0));
  for (const item of ['icecream', 'snowball', 'horseshoe'] as const) assert.ok(funnyMessage(item, 0).length > 0);
  setLocale('en');
  assert.equal(t('start'), 'Let’s make mischief');
});

test('current real-location weather controls rain, snow, fog, thunderstorms and day/night', () => {
  assert.deepEqual(parseWeather({ current: { temperature_2m: -3.2, weather_code: 73, is_day: 0, wind_speed_10m: 12, wind_direction_10m: 270 } }), {
    temperature: -3.2, condition: 'snow', isDay: false, windSpeed: 12, windDirection: 270,
  });
  assert.equal(conditionForCode(0), 'clear');
  assert.equal(conditionForCode(3), 'cloudy');
  assert.equal(conditionForCode(45), 'fog');
  assert.equal(conditionForCode(61), 'rain');
  assert.equal(conditionForCode(95), 'storm');
});

test('invalid weather is surfaced rather than invented or silently treated as sunshine', () => {
  for (const value of [
    null, {}, { current: {} },
    { current: { temperature_2m: null, weather_code: 0, is_day: 1, wind_speed_10m: 2, wind_direction_10m: 90 } },
    { current: { temperature_2m: 12, weather_code: 999, is_day: 1, wind_speed_10m: 2, wind_direction_10m: 90 } },
    { current: { temperature_2m: 12, weather_code: 0, is_day: 1, wind_speed_10m: -1, wind_direction_10m: 90 } },
    { current: { temperature_2m: 12, weather_code: 0, is_day: 1, wind_speed_10m: 2, wind_direction_10m: 361 } },
  ]) {
    assert.throws(() => parseWeather(value));
  }
});
