import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEventCallback } from './useEventCallback';
import { readJSON, readStored, writeJSON, writeStored } from '../services/storage';
import { timeOfDayNow } from '../lib/daylight';
import {
  TIMES_OF_DAY,
  WEATHER_MODES,
  WEATHER_PRESET_LIMIT,
  locateBrowser,
  searchPlaces,
  fetchCurrentWeather,
  moveWeatherPreset,
  nextRandomWeather,
  normalizeWeatherCoords,
  RANDOM_WEATHER_INTERVAL_MS,
  renameWeatherPreset,
  validateWeatherPresets,
} from '../lib/weather';

/** Owns manual scenes, forecast requests, and mutually exclusive sky schedules. */
export function useWeatherController({ showToast, soundMix, applySoundMix }) {
  // ---- Ambient ----
  // Persisted (and whitelisted) exactly like timeOfDay. It wasn't, and that
  // quietly broke the Weather-conditions matrix, whose whole point is that ONE
  // tap sets BOTH axes: pick "cloudy night", relaunch, and only the night came
  // back.
  const [weatherMode, setWeatherModeState] = useState(() => {
    const saved = readStored("tasknook.weatherMode");
    return WEATHER_MODES.includes(saved) ? saved : "off";
  });
  const [weatherUnit, setWeatherUnitState] = useState(() =>
    readStored("tasknook.weatherUnit") === "C" ? "C" : "F"
  );
  const setWeatherUnit = useCallback((unit) => {
    const next = unit === "C" ? "C" : "F";
    setWeatherUnitState(next);
    writeStored("tasknook.weatherUnit", next);
  }, []);
  const [timeOfDay, setTimeOfDayState] = useState(() => {
    const saved = readStored("tasknook.timeOfDay");
    return TIMES_OF_DAY.includes(saved) ? saved : "night";
  });
  // Follow the wall clock, with no location and no network. Separate from
  // "Match my real weather" on purpose: that one needs geolocation, a fetch, and
  // your acceptance of the real weather visual — three things to want in order to
  // get the one thing most people are after, which is that the room is dark when
  // it's dark out.
  const [autoTimeOfDay, setAutoTimeOfDayState] = useState(
    () => readStored("tasknook.timeOfDay.auto") === "1"
  );
  // ---- Real-world weather ----
  const [realWeather, setRealWeather] = useState(null);
  const [weatherStatus, setWeatherStatus] = useState("idle"); // idle | loading | ready | error
  const [weatherError, setWeatherError] = useState("");
  // Candidate places from the last city search, when the name matched more
  // than one. Empty means nothing to disambiguate.
  const [weatherPlaces, setWeatherPlaces] = useState([]);
  const [weatherLocationLabel, setWeatherLocationLabel] = useState(
    () => readStored("tasknook.weather.location") || ""
  );
  const [autoMatchWeather, setAutoMatchWeatherState] = useState(
    () => readStored("tasknook.weather.automatch") === "1"
  );
  // Weather that drifts on its own, like the real thing — no location, no
  // network, unlike "Match my real weather" above. Owns weatherMode the same
  // way auto-match and a manual pick do, so all three stay mutually
  // exclusive: only one thing may be driving the sky at a time.
  const [autoRandomWeather, setAutoRandomWeather] = useState(
    () => readStored("tasknook.weather.random") === "1"
  );
  const weatherCoordsRef = useRef(undefined);
  if (weatherCoordsRef.current === undefined) {
    // Read the device cache once, not on every task or room render. Null is a
    // valid initialized value: invalid/missing coordinates need geolocation.
    weatherCoordsRef.current = normalizeWeatherCoords(readJSON("tasknook.weather.coords", null));
  }
  const autoMatchRef = useRef(autoMatchWeather);
  // Async weather responses read this ref. Advance it in the same event as the
  // setting, rather than waiting for an effect, so a response settling between
  // click and render cannot apply a mode the user just switched off (or miss a
  // mode they just switched on).
  const setAutoMatchWeather = useCallback((value) => {
    const next = Boolean(value);
    autoMatchRef.current = next;
    setAutoMatchWeatherState(next);
  }, []);
  // So a random-weather roll (fired from inside a setTimeout) always steps
  // from the CURRENT condition, not one captured when the effect last ran —
  // without pulling weatherMode into that effect's deps, which would tear
  // down and restart the whole schedule on every roll.
  const weatherModeRef = useRef(weatherMode);
  const [weatherPresets, setWeatherPresets] = useState(() => {
    try {
      return validateWeatherPresets(readJSON("tasknook.weather.presets", []));
    } catch {
      return [];
    }
  });

  const weatherFetchRef = useRef({ id: 0, active: false });
  const weatherSearchRef = useRef(0);
  // ---------- Ambient ----------
  // Weather quick-picks drive ONLY the visual (overlay + cottage window).
  // Sound is the mixer's business — picking a rainy scene without rain audio
  // is a legitimate mood, so the two never auto-couple.
  // Internal appliers: what auto-match calls. The PUBLIC setters below are
  // what the UI calls, and a manual pick switches auto-match OFF — otherwise
  // the 15-minute refresh silently overwrites the user's choice and the two
  // settings fight each other.
  const applyWeatherVisual = (nextMode) => {
    setWeatherModeState(nextMode);
    writeStored("tasknook.weatherMode", nextMode);
  };
  const applyTimeOfDay = (mode) => {
    setTimeOfDayState(mode);
    writeStored("tasknook.timeOfDay", mode);
  };
  const setWeather = (nextMode) => {
    if (autoMatchRef.current) setAutoMatchWeather(false);
    // A hand-picked condition has to switch random weather off too, or the
    // next scheduled roll silently overwrites it a half hour later.
    setAutoRandomWeather(false);
    applyWeatherVisual(nextMode);
  };
  const setTimeOfDay = (mode) => {
    if (autoMatchRef.current) setAutoMatchWeather(false);
    // A hand-picked hour has to switch the clock off too, or the next tick
    // silently overwrites it — the same fight auto-match already had.
    setAutoTimeOfDay(false);
    applyTimeOfDay(mode);
  };

  // Mutually exclusive with auto-match, which also owns the time of day and does
  // it better when it's available (real sunrise/sunset knows your latitude and
  // the season; these are fixed bands). Layering them would just mean two
  // writers racing over one value.
  const setAutoTimeOfDay = (on) => {
    setAutoTimeOfDayState(on);
    writeStored("tasknook.timeOfDay.auto", on ? "1" : "0");
    if (on) {
      if (autoMatchRef.current) setAutoMatchWeather(false);
      applyTimeOfDay(timeOfDayNow());
    }
  };
  // A named snapshot of the whole ambience "scene" — weather visual, time of
  // day, and the full sound mix — recalled in one click.
  const saveWeatherPreset = (name) => {
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) return false;
    const replacing = weatherPresets.some((preset) => preset.name === trimmed);
    if (!replacing && weatherPresets.length >= WEATHER_PRESET_LIMIT) {
      showToast(`That's all ${WEATHER_PRESET_LIMIT} saved scenes — remove one first 🌿`);
      return false;
    }
    const preset = { name: trimmed, weatherMode, timeOfDay, soundMix };
    // Persist outside the updater (purity — StrictMode double-invokes them).
    const next = [...weatherPresets.filter((p) => p.name !== trimmed), preset];
    writeStored("tasknook.weather.presets", JSON.stringify(next));
    setWeatherPresets(next);
    return true;
  };
  const applyWeatherPreset = (name) => {
    const preset = weatherPresets.find((p) => p.name === name);
    if (!preset) return;
    // (Presets saved before the mixer also carry a `weatherVolume` — it drove
    // a slider that no longer exists and is simply ignored now.)
    // Recalling a scene is a manual pick: use the internal appliers for both
    // axes and disable auto-match EXPLICITLY — the old mix of one internal
    // and one public setter got the same net result only by accident.
    // Through the same whitelists the storage READS use. Presets are only
    // written from already-valid live state, so this isn't reachable today — but
    // the appliers write straight back into the whitelist-guarded
    // `tasknook.weatherMode` / `tasknook.timeOfDay` keys, so one hand-edited or
    // legacy preset could put a value in there that the scene's lookup tables
    // don't know. Cheap to close, and it makes the guarantee "these two keys only
    // ever hold known values" true on every path rather than by luck.
    applyWeatherVisual(
      WEATHER_MODES.includes(preset.weatherMode) ? preset.weatherMode : weatherMode
    );
    applyTimeOfDay(TIMES_OF_DAY.includes(preset.timeOfDay) ? preset.timeOfDay : timeOfDay);
    // Recalling a snapshot is a manual choice. Every automatic writer must
    // stand down or it can replace half of the recalled scene moments later.
    setAutoMatchWeather(false);
    setAutoRandomWeather(false);
    setAutoTimeOfDay(false);
    // A saved scene is an explicit user snapshot, so restoring its sounds IS
    // what applying it means (unlike the weather quick-picks, which are
    // visual-only). Legacy presets from before the mixer just set the visual.
    if (preset.soundMix) applySoundMix(preset.soundMix);
  };
  const deleteWeatherPreset = (name) => {
    const next = weatherPresets.filter((p) => p.name !== name);
    writeStored("tasknook.weather.presets", JSON.stringify(next));
    setWeatherPresets(next);
    return true;
  };
  const renameSavedWeatherPreset = (name, nextName) => {
    const clean = nextName.trim().slice(0, 60);
    if (clean === name) return true;
    const next = renameWeatherPreset(weatherPresets, name, nextName);
    if (next === weatherPresets) {
      showToast("Choose a unique name for that scene 🌿");
      return false;
    }
    writeJSON("tasknook.weather.presets", next);
    setWeatherPresets(next);
    return true;
  };
  const moveSavedWeatherPreset = (name, direction) => {
    const next = moveWeatherPreset(weatherPresets, name, direction);
    if (next === weatherPresets) return false;
    writeJSON("tasknook.weather.presets", next);
    setWeatherPresets(next);
    return true;
  };

  // ---------- Real-world weather ----------
  useEffect(() => {
    autoMatchRef.current = autoMatchWeather;
    writeStored("tasknook.weather.automatch", autoMatchWeather ? "1" : "0");
  }, [autoMatchWeather]);

  /**
   * Fetch real conditions. `background: true` for the silent 15-minute poll.
   *
   * A background refresh must never touch the visible status: a transient blip
   * while the panel happened to be open flipped it to "error" with an alarming
   * message, for something the user didn't ask for and can't act on — and the
   * previous good reading is still perfectly serviceable. Only a refresh the user
   * triggered gets to report failure.
   */
  const refreshRealWeather = useCallback(async (coordsOverride, { background = false } = {}) => {
    // A quiet poll never gets to supersede a location/search the user just
    // requested. Foreground requests do supersede older work, and only the
    // newest response may write the shared weather state.
    if (background && weatherFetchRef.current.active) return false;
    const requestId = weatherFetchRef.current.id + 1;
    weatherFetchRef.current = { id: requestId, active: true };
    if (!background) {
      // "Use my location" (or an explicit place choice) supersedes a city
      // search still in flight. Without this, its late candidate list could
      // reopen after the newer weather had already loaded.
      weatherSearchRef.current += 1;
      setWeatherPlaces([]);
      setWeatherStatus("loading");
      setWeatherError("");
    }
    try {
      const coords = normalizeWeatherCoords(
        coordsOverride || weatherCoordsRef.current || (await locateBrowser())
      );
      if (!coords) throw new Error("That location has invalid coordinates");
      if (requestId !== weatherFetchRef.current.id) return false;
      weatherCoordsRef.current = coords;
      writeStored("tasknook.weather.coords", JSON.stringify(coords));
      const data = await fetchCurrentWeather(coords.lat, coords.lon);
      if (requestId !== weatherFetchRef.current.id) return false;
      setRealWeather(data);
      setWeatherStatus("ready");
      if (autoMatchRef.current) {
        // Internal appliers — the public setters would disable auto-match.
        setWeatherModeState(data.mode);
        writeStored("tasknook.weatherMode", data.mode);
        setTimeOfDayState(data.timeOfDay);
        writeStored("tasknook.timeOfDay", data.timeOfDay);
      }
      return true;
    } catch (err) {
      if (requestId !== weatherFetchRef.current.id) return false;
      if (background) return false; // keep the last good reading and stay quiet
      setWeatherStatus("error");
      setWeatherError(err.message || "Couldn't get the weather");
      return false;
    } finally {
      if (requestId === weatherFetchRef.current.id) {
        weatherFetchRef.current = { id: requestId, active: false };
      }
    }
  }, []);

  /** Commit to one place: remember it and fetch its weather. */
  const chooseWeatherPlace = async (place) => {
    weatherSearchRef.current += 1;
    setWeatherPlaces([]);
    setWeatherLocationLabel(place.label);
    writeStored("tasknook.weather.location", place.label);
    await refreshRealWeather({ lat: place.lat, lon: place.lon });
  };

  const searchWeatherCity = async (name) => {
    const searchId = weatherSearchRef.current + 1;
    weatherSearchRef.current = searchId;
    // A prior geolocation/forecast request is now obsolete. It may still use
    // the network, but its request id can no longer write shared UI state.
    const weatherGuardId = weatherFetchRef.current.id + 1;
    weatherFetchRef.current = {
      id: weatherGuardId,
      // Also block the silent 15-minute poll while the foreground search is
      // deciding which location should own the display.
      active: true,
    };
    setWeatherStatus("loading");
    setWeatherError("");
    setWeatherPlaces([]);
    try {
      const places = await searchPlaces(name);
      if (searchId !== weatherSearchRef.current) return;
      // One match is unambiguous — don't make someone confirm it. Several
      // means the name is genuinely shared (Gainesville is in Florida AND
      // Alabama), and guessing for them is how you end up showing the wrong
      // state's weather with no way to correct it.
      if (places.length === 1) {
        await chooseWeatherPlace(places[0]);
        return;
      }
      setWeatherPlaces(places);
      setWeatherStatus("idle");
    } catch (err) {
      if (searchId !== weatherSearchRef.current) return;
      setWeatherStatus("error");
      setWeatherError(err.message || "Couldn't find that place");
    } finally {
      if (weatherFetchRef.current.id === weatherGuardId) {
        weatherFetchRef.current = { id: weatherGuardId, active: false };
      }
    }
  };

  const toggleAutoMatchWeather = () => {
    // Side effects (other setState calls) outside the updater — updaters
    // must be pure, and `autoMatchWeather` is already in scope.
    const next = !autoMatchWeather;
    if (next && realWeather) {
      applyWeatherVisual(realWeather.mode);
      applyTimeOfDay(realWeather.timeOfDay);
    }
    // Auto-match owns the time of day too, so the two can't both be on —
    // otherwise its 15-minute refresh and the clock tick take turns overwriting
    // each other's value.
    if (next) setAutoTimeOfDay(false);
    // And it owns weatherMode, same axis random weather drives — the two
    // refreshes would otherwise fight over the sky.
    if (next) setAutoRandomWeather(false);
    setAutoMatchWeather(next);
  };

  // Turning random weather on hands weatherMode to the drift schedule below;
  // auto-match (which also owns weatherMode) has to stand down for the same
  // reason it stands down for a manual pick.
  const toggleRandomWeather = () => {
    const next = !autoRandomWeather;
    if (next && autoMatchRef.current) setAutoMatchWeather(false);
    setAutoRandomWeather(next);
  };

  // While the clock is driving the scene, re-check it. A minute is far finer
  // than the bands need (they turn over on the hour), but it's one cheap
  // comparison and it means a room left open through dusk actually gets dark
  // instead of waiting for a reload. `applyTimeOfDay` is the internal applier,
  // so this doesn't switch itself off the way a manual pick does.
  useEffect(() => {
    if (!autoTimeOfDay) return undefined;
    applyTimeOfDay(timeOfDayNow());
    const id = setInterval(() => applyTimeOfDay(timeOfDayNow()), 60 * 1000);
    return () => clearInterval(id);
    // No exhaustive-deps suppression needed: `applyTimeOfDay` only calls a
    // setState and a storage write, so a stale closure of it behaves identically
    // and re-subscribing on every render would tear the interval down for nothing.
  }, [autoTimeOfDay]);

  // While auto-match is on, keep real conditions from drifting stale.
  useEffect(() => {
    if (!autoMatchWeather) return undefined;
    refreshRealWeather();
    const id = setInterval(
      () => refreshRealWeather(undefined, { background: true }),
      15 * 60 * 1000
    );
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMatchWeather]);

  useEffect(() => {
    weatherModeRef.current = weatherMode;
  }, [weatherMode]);

  useEffect(() => {
    writeStored("tasknook.weather.random", autoRandomWeather ? "1" : "0");
  }, [autoRandomWeather]);

  // Random weather: a condition holds for RANDOM_WEATHER_INTERVAL_MS (30
  // minutes), then steps to a new one via nextRandomWeather's weighted
  // transitions. `nextRollAt` persists across reloads — closing the app
  // doesn't pause the clock, so reopening past a scheduled roll catches up
  // immediately instead of waiting out a stale timer, the same reasoning
  // the music bar's resume-on-boot already follows.
  useEffect(() => {
    if (!autoRandomWeather) return undefined;
    let timer;
    const roll = () => {
      applyWeatherVisual(nextRandomWeather(weatherModeRef.current));
      const at = Date.now() + RANDOM_WEATHER_INTERVAL_MS;
      writeStored("tasknook.weather.random.nextRollAt", String(at));
      timer = setTimeout(roll, RANDOM_WEATHER_INTERVAL_MS);
    };
    const savedAt = Number(readStored("tasknook.weather.random.nextRollAt"));
    const remaining = savedAt > 0 ? savedAt - Date.now() : 0;
    timer = setTimeout(roll, Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [autoRandomWeather]);

  const stableSetWeather = useEventCallback(setWeather);
  const stableSetTimeOfDay = useEventCallback(setTimeOfDay);
  const stableSetAutoTimeOfDay = useEventCallback(setAutoTimeOfDay);
  const stableSaveWeatherPreset = useEventCallback(saveWeatherPreset);
  const stableApplyWeatherPreset = useEventCallback(applyWeatherPreset);
  const stableDeleteWeatherPreset = useEventCallback(deleteWeatherPreset);
  const stableRenameSavedWeatherPreset = useEventCallback(renameSavedWeatherPreset);
  const stableMoveSavedWeatherPreset = useEventCallback(moveSavedWeatherPreset);
  const stableChooseWeatherPlace = useEventCallback(chooseWeatherPlace);
  const stableSearchWeatherCity = useEventCallback(searchWeatherCity);
  const stableToggleAutoMatchWeather = useEventCallback(toggleAutoMatchWeather);
  const stableToggleRandomWeather = useEventCallback(toggleRandomWeather);
  return useMemo(() => ({
    weatherMode, setWeather: stableSetWeather, timeOfDay,
    setTimeOfDay: stableSetTimeOfDay, realWeather,
    weatherStatus, weatherError, weatherLocationLabel, weatherPlaces,
    weatherUnit, setWeatherUnit, chooseWeatherPlace: stableChooseWeatherPlace,
    autoMatchWeather, autoRandomWeather,
    toggleRandomWeather: stableToggleRandomWeather, autoTimeOfDay,
    setAutoTimeOfDay: stableSetAutoTimeOfDay,
    toggleAutoMatchWeather: stableToggleAutoMatchWeather, refreshRealWeather,
    searchWeatherCity: stableSearchWeatherCity, weatherPresets,
    saveWeatherPreset: stableSaveWeatherPreset,
    applyWeatherPreset: stableApplyWeatherPreset,
    deleteWeatherPreset: stableDeleteWeatherPreset,
    renameSavedWeatherPreset: stableRenameSavedWeatherPreset,
    moveSavedWeatherPreset: stableMoveSavedWeatherPreset,
  }), [
    weatherMode, stableSetWeather, timeOfDay, stableSetTimeOfDay, realWeather,
    weatherStatus, weatherError, weatherLocationLabel, weatherPlaces,
    weatherUnit, setWeatherUnit, stableChooseWeatherPlace, autoMatchWeather,
    autoRandomWeather, stableToggleRandomWeather, autoTimeOfDay,
    stableSetAutoTimeOfDay, stableToggleAutoMatchWeather, refreshRealWeather,
    stableSearchWeatherCity, weatherPresets, stableSaveWeatherPreset,
    stableApplyWeatherPreset, stableDeleteWeatherPreset,
    stableRenameSavedWeatherPreset, stableMoveSavedWeatherPreset,
  ]);

}
