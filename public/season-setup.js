import { randomPlayerId } from './ids.js';

// Only reusable setup crosses into the fresh draft. No gameplay state or roles.
export function freshSeasonSetup(source) {
  return {
    name: source.name,
    config: structuredClone(source.config),
    players: source.players.map(({ name, series, bio, portrait }) => ({
      id: randomPlayerId(), name, series, bio, portrait
    })),
    editing: false,
    restartFrom: source.name
  };
}
