import type { ToolName } from '../input/tools';
import { touch } from '../state';
export interface ToolInfo {
  name: ToolName;
  label: string;
  hint: string;
  icon: string;
}
export const TOOLS: ToolInfo[] = [
  {
    name: 'look',
    label: 'Se',
    hint: touch
      ? 'Dra sidelengs for å snu, opp og ned for å tilte. To fingre reiser og zoomer, tre tilter.'
      : 'Dra for å snu og tilte, også med høyre museknapp. Reis med WASD, zoom med hjulet.',
    icon: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  },
  {
    name: 'land',
    label: 'Terreng',
    hint: 'Hold og dra for å forme bakken.',
    icon: '<path d="m2 19 7-12 4 6 2-3 7 9Z"/>',
  },
  {
    name: 'stream',
    label: 'Bekk',
    hint: 'Tegn en bekk. Den renner nedover av seg selv.',
    icon: '<path d="M3 7c4-4 6 4 9 0s6 2 9-1M3 13c4-4 6 4 9 0s6 2 9-1M3 19c4-4 6 4 9 0s6 2 9-1"/>',
  },
  {
    name: 'bridge',
    label: 'Bro',
    hint: 'Tegn fra bredd til bredd.',
    icon: '<path d="M2 9c6-4 14-4 20 0v9h-4a6 6 0 0 0-12 0H2Z"/>',
  },
  {
    name: 'path',
    label: 'Sti',
    hint: 'Tegn en sti. Krysser den vann, får du en bro.',
    icon: '<path d="M8 21c-1-5 8-5 7-9s-8-3-5-9M14 21c0-3 6-5 5-9s-6-4-4-9"/>',
  },
  {
    name: 'house',
    label: 'Hus',
    hint: 'Dra ut et hus. Trykk på et hus for å endre det, dra for å flytte.',
    icon: '<path d="m3 11 9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>',
  },
  {
    name: 'tower',
    label: 'Tårn',
    hint: 'Trykk for et tårn, eller dra for å gjøre det bredere.',
    icon: '<path d="m6 9 6-7 6 7ZM8 9v12h8V9M12 13v2"/>',
  },
  {
    name: 'tree',
    label: 'Trær',
    hint: 'Trykk eller dra for å plante.',
    icon: '<path d="M12 21v-7M12 3a5 5 0 0 0-4 8 4 4 0 0 0 4 4 4 4 0 0 0 4-4 5 5 0 0 0-4-8Z"/>',
  },
  {
    name: 'lamp',
    label: 'Lykt',
    hint: 'Trykk for å sette en lykt. Den tennes om kvelden.',
    icon: '<path d="M12 22V13M9 22h6M8 6h8l-1 7H9ZM9 6l3-4 3 4"/>',
  },
  {
    name: 'erase',
    label: 'Fjern',
    hint: 'Dra over det du vil fjerne.',
    icon: '<path d="m8 20-5-5L14 4l7 7-9 9ZM8 9l7 7M12 20h9"/>',
  },
];
