import { useCallback, useMemo, useState } from 'react';
import { useEventCallback } from './useEventCallback';
import { readJSON, readStored, writeJSON, writeStored } from '../services/storage';
import {
  CUSTOM_STATION_LIMIT,
  moveStation,
  renameStation,
  resolveMusicLink,
  stationKey,
  validateCustomStations,
} from '../lib/musicLink';
// A few cozy lofi streams to start with; users can add their own via YouTube or Spotify link.
// Stored as video ids, not playlist ids. Links like ...&list=RD<id> are
// YouTube's auto-generated "radio" mixes, and RD… lists refuse to load in an
// iframe embed — the underlying video plays fine.
// The two "lofi ... radio" LIVE streams were removed 2026-07 — they refused
// to play in the embedded player (user-verified), while regular videos and
// playlists work fine.
// SPOTIFY stations behave differently from YouTube ones, and the difference is
// a trade, not an upgrade: the embed brings its own transport, so you can skip
// between tracks on an album (which a single YouTube video can't do) — but
// Spotify's embed keeps playback to itself, so TaskNook's own bar can't drive
// it and won't show a position, and an embed plays 30-second PREVIEWS unless
// the listener is signed in to Spotify Premium in that browser. That's why the
// YouTube version of the same set stays in the list rather than being replaced:
// one plays in full for everyone, the other is skippable.
// An `artist` link deliberately isn't accepted (`lib/spotify.js`) — only
// playlist/album/track/show/episode have an embed that plays.
const BUILT_IN_STATIONS = [
  { provider: "youtube", id: "4xDzrJKXOOY", label: "synthwave radio 🌃" },
  { provider: "youtube", id: "foEjHAkrIDA", label: "secret cafe r&b ☕" },
  { provider: "youtube", id: "mWI10M1M7JM", label: "jazzy chillhop 🧺" },
  { provider: "youtube", id: "WPfOjN8aY-Y", label: "weathering with you 🌦️" },
  {
    provider: "youtube",
    kind: "playlist",
    id: "PLwzQP2wCE5w5_L9yjomQyX2CMFa0T-pw_",
    label: "homework music 📝",
  },
  {
    provider: "spotify",
    kind: "album",
    id: "1c5jK2Zo2yKEHGmSedVbwE",
    label: "secret cafe r&b ☕ (skippable)",
  },
];

/** Owns the station library, active transport and startup preference. */
export function useMusicLibrary({ showToast }) {
  // Settings → "Music on startup" — default true. This restores the transport
  // and saved position, but MusicDock deliberately waits for Play before it
  // creates an external YouTube/Spotify renderer; startup itself stays local
  // and responsive. Read directly alongside musicOn's own initializer rather
  // than depending on a separate state's init order.
  const [autoResumeMusic, setAutoResumeMusicState] = useState(
    () => readStored("tasknook.autoResumeMusic") !== "0"
  );
  const setAutoResumeMusic = useCallback((value) => {
    setAutoResumeMusicState(value);
    writeStored("tasknook.autoResumeMusic", value ? "1" : "0");
  }, []);
  // Persisted, so the transport bar comes back after a relaunch showing where
  // the music stopped — closing the app shouldn't cost you your station.
  // Gated on autoResumeMusic: with it off, a session that ended with music
  // playing must still boot silent — "off" has to mean off, every time.
  const [musicOn, setMusicOn] = useState(
    () =>
      readStored("tasknook.music.on") === "1" &&
      readStored("tasknook.autoResumeMusic") !== "0"
  );

  const [customStations, setCustomStations] = useState(() => {
    try {
      return validateCustomStations(readJSON("tasknook.music.custom", []));
    } catch {
      return [];
    }
  });
  const [activeStationKey, setActiveStationKey] = useState(
    () => readStored("tasknook.music.station") || stationKey(BUILT_IN_STATIONS[0])
  );
  // Memoised so its identity is stable: a fresh array every render made every
  // consumer's effect deps change on any store update at all.
  const musicStations = useMemo(
    () => [...BUILT_IN_STATIONS, ...customStations],
    [customStations]
  );
  // A saved key that no longer resolves — a built-in was retired (two lofi
  // streams were), or a custom station removed — used to leave the transport
  // bar rendering NOTHING: no controls, and no ✕ to stop the music. Always
  // resolve to a station that actually exists.
  const activeStation =
    musicStations.find((s) => stationKey(s) === activeStationKey) || musicStations[0];
  const resolvedStationKey = stationKey(activeStation);

  const toggleMusic = () => {
    // Outside the updater — updaters must stay pure (StrictMode double-invokes).
    writeStored("tasknook.music.on", musicOn ? "0" : "1");
    setMusicOn((m) => !m);
  };

  const setStation = (key) => {
    setActiveStationKey(key);
    writeStored("tasknook.music.station", key);
  };
  const selectStation = (station) => {
    setStation(stationKey(station));
    setMusicOn(true);
    writeStored("tasknook.music.on", "1");
  };

  // Adds (and switches to) a station from a pasted YouTube or Spotify link.
  // Returns a short status so the UI can distinguish a bad link from a full list.
  const addCustomStation = (url, label) => {
    const resolved = resolveMusicLink(url);
    if (!resolved) return "invalid";
    const station = { ...resolved, label: label.trim() || "custom station 🎧", custom: true };
    const key = stationKey(station);
    if (!musicStations.some((s) => stationKey(s) === key)) {
      if (customStations.length >= CUSTOM_STATION_LIMIT) {
        showToast(`That's all ${CUSTOM_STATION_LIMIT} custom stations — remove one first 🎧`);
        return "limit";
      }
      const next = [...customStations, station];
      setCustomStations(next);
      writeStored("tasknook.music.custom", JSON.stringify(next));
    }
    selectStation(station);
    return true;
  };

  const removeCustomStation = (station) => {
    const key = stationKey(station);
    const next = customStations.filter((s) => stationKey(s) !== key);
    setCustomStations(next);
    writeStored("tasknook.music.custom", JSON.stringify(next));
    if (activeStationKey === key) setStation(stationKey(BUILT_IN_STATIONS[0]));
  };

  const renameCustomStation = (station, label) => {
    const next = renameStation(customStations, stationKey(station), label);
    if (next === customStations) return false;
    setCustomStations(next);
    writeJSON("tasknook.music.custom", next);
    return true;
  };

  const moveCustomStation = (station, direction) => {
    const next = moveStation(customStations, stationKey(station), direction);
    if (next === customStations) return false;
    setCustomStations(next);
    writeJSON("tasknook.music.custom", next);
    return true;
  };

  const stableToggleMusic = useEventCallback(toggleMusic);
  const stableSelectStation = useEventCallback(selectStation);
  const stableAddCustomStation = useEventCallback(addCustomStation);
  const stableRemoveCustomStation = useEventCallback(removeCustomStation);
  const stableRenameCustomStation = useEventCallback(renameCustomStation);
  const stableMoveCustomStation = useEventCallback(moveCustomStation);
  return useMemo(() => ({
    musicOn,
    toggleMusic: stableToggleMusic,
    autoResumeMusic, setAutoResumeMusic, musicStations,
    activeStationKey: resolvedStationKey, selectStation: stableSelectStation,
    addCustomStation: stableAddCustomStation,
    removeCustomStation: stableRemoveCustomStation,
    renameCustomStation: stableRenameCustomStation,
    moveCustomStation: stableMoveCustomStation,
  }), [
    musicOn, stableToggleMusic,
    autoResumeMusic, setAutoResumeMusic, musicStations, resolvedStationKey,
    stableSelectStation, stableAddCustomStation, stableRemoveCustomStation,
    stableRenameCustomStation, stableMoveCustomStation,
  ]);

}
