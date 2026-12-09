import { describe, it, expect } from 'vitest';
import { can, readOnly, menuFor } from '../src/core/roles.js';
import { siteFromPath } from '../src/views/cr-import.js';

describe('Droits CR', () => {
  it('import réservé aux admins, suivi en lecture pour le RS', () => {
    expect(can('admin', 'cr:import')).toBe(true);
    expect(can('user', 'cr:import')).toBe(false);
    expect(can('user', 'cr:suivi')).toBe(false);
    expect(can('rs', 'cr:import')).toBe(false);
    expect(can('rs', 'cr:suivi')).toBe(true);
    expect(readOnly('rs', 'cr:suivi')).toBe(true);
    expect(menuFor('user').some((a) => a.id === 'cr')).toBe(false);
  });
  it('site deviné depuis le dossier Dropbox', () => {
    expect(siteFromPath('Contrôles/ESSEC/2026/rapport.pdf', ['Votre site', 'ESSEC'])).toBe('ESSEC');
    expect(siteFromPath('rapport.pdf', ['ESSEC'])).toBe('');
  });
});
