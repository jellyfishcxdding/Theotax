import type { ActivePOV } from '../../game/types';

export interface DialogLine {
  speaker: string;
  pov: ActivePOV;
  text: string;
}
