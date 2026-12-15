import { describe, it, expect } from 'vitest';
import { can, readOnly, menuFor, canWriteKind } from '../src/core/roles.js';
import { siteFromPath } from '../src/views/cr-import.js';

describe('Droits CR', () => {
  it('import réservé aux admins, suivi en lecture pour le RS', () => {
    expect(can('admin', 'cr:import')).toBe(true);
    expect(can('user', 'cr:import')).toBe(false);
    expect(can('user', 'cr:suivi')).toBe(false);
    expect(can('rs', 'cr:import')).toBe(false);
    expect(can('rs', 'cr:suivi')).toBe(true);
    expect(readOnly('rs', 'cr:suivi')).toBe(false); // RA/RS mettent à jour l'état des réserves (Joe 15/12)
    expect(readOnly('ra', 'cr:suivi')).toBe(false);
    expect(readOnly('user', 'cr:suivi')).toBe(true);
    expect(canWriteKind('ra', 'cr')).toBe(true);
    expect(canWriteKind('user', 'cr')).toBe(false);
    expect(canWriteKind('admin', 'cr')).toBe(true);
    expect(menuFor('user').some((a) => a.id === 'cr')).toBe(false);
  });
  it('site deviné depuis le dossier Dropbox', () => {
    expect(siteFromPath('Contrôles/ESSEC/2026/rapport.pdf', ['Votre site', 'ESSEC'])).toBe('ESSEC');
    expect(siteFromPath('rapport.pdf', ['ESSEC'])).toBe('');
  });
});
