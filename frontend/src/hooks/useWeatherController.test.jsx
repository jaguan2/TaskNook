// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useWeatherController } from './useWeatherController';
import { fetchCurrentWeather, searchPlaces } from '../lib/weather';
import { writeJSON } from '../services/storage';

vi.mock('../lib/weather', async importOriginal => ({
  ...await importOriginal(), fetchCurrentWeather: vi.fn(), searchPlaces: vi.fn(),
}));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const options = { showToast: vi.fn(), soundMix: {}, applySoundMix: vi.fn() };

it('reads cached coordinates once and uses the newly selected location after unrelated renders', async () => {
  writeJSON('tasknook.weather.coords', { lat: 10, lon: 20 });
  const reads = vi.spyOn(Storage.prototype, 'getItem');
  fetchCurrentWeather.mockResolvedValue({ mode: 'rain', timeOfDay: 'day' });
  const { result, rerender } = renderHook(() => useWeatherController(options));
  for (let i = 0; i < 20; i++) rerender();
  expect(reads.mock.calls.filter(([key]) => key === 'tasknook.weather.coords')).toHaveLength(1);
  await act(() => result.current.refreshRealWeather({ lat: 30, lon: 40 }));
  rerender();
  await act(() => result.current.refreshRealWeather());
  expect(fetchCurrentWeather.mock.calls).toEqual([[30, 40], [30, 40]]);
  expect(result.current.realWeather).toEqual({ mode: 'rain', timeOfDay: 'day' });
});

it('keeps a newer city search visible when an older forecast finishes', async () => {
  let resolveForecast;
  fetchCurrentWeather.mockReturnValue(new Promise(resolve => { resolveForecast = resolve; }));
  const candidates = [{ label: 'Paris, France', lat: 48.8, lon: 2.3 }, { label: 'Paris, Texas', lat: 33.6, lon: -95.6 }];
  searchPlaces.mockResolvedValue(candidates);
  const { result } = renderHook(() => useWeatherController(options));
  let forecast;
  act(() => { forecast = result.current.refreshRealWeather({ lat: 10, lon: 20 }); });
  await act(() => result.current.searchWeatherCity('Paris'));
  await act(async () => { resolveForecast({ mode: 'snow', timeOfDay: 'night' }); await forecast; });
  expect(result.current.weatherPlaces).toEqual(candidates);
  expect(result.current.weatherStatus).toBe('idle');
  expect(result.current.realWeather).toBeNull();
});
