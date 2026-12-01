// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_CHARACTER } from '../lib/profile';
import CharacterStage from './ProfileCharacterStage';

const draws = vi.hoisted(() => vi.fn());

vi.mock('./character', () => ({ Resident: ({ character }) => {
  draws(); return <g data-stage-skin={character.skin} />;
} }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('keeps its camera and skips character drawing during unrelated panel updates', () => {
  const character = { ...DEFAULT_CHARACTER };
  const { rerender, container } = render(<CharacterStage character={character} view="front" />);
  const stage = screen.getByRole('img');
  const initial = stage.getAttribute('viewBox');
  fireEvent.wheel(stage, { deltaY: -120 });
  const zoomed = stage.getAttribute('viewBox');
  expect(zoomed).not.toBe(initial);
  const count = draws.mock.calls.length;
  for (let i = 0; i < 10; i++) rerender(<CharacterStage character={character} view="front" />);
  expect(draws).toHaveBeenCalledTimes(count);
  expect(stage.getAttribute('viewBox')).toBe(zoomed);
  rerender(<CharacterStage character={{ ...character, skin: '#d6a284' }} view="front" />);
  expect(container.querySelector('[data-stage-skin]').getAttribute('data-stage-skin')).toBe('#d6a284');
  expect(draws).toHaveBeenCalledTimes(count + 1);
  expect(stage.getAttribute('viewBox')).toBe(zoomed);
});
