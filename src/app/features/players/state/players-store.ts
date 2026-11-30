import { Injectable, signal } from '@angular/core';
import { Player } from '../domains/models/player';
import { POSITIONS } from '../domains/models/position';

const positionById = (id: number) => {
  const position = POSITIONS.find((item) => item.id === id);
  if (!position) {
    throw new Error(`Unknown position id: ${id}`);
  }
  return position;
};

const INITIAL_PLAYERS: Player[] = [
  {
    id: '1',
    name: 'Lucas',
    surname: 'Martín Ruiz',
    dorsal: 1,
    position: positionById(1),
    team: 1,
    photo: null,
  },
  {
    id: '2',
    name: 'Hugo',
    surname: 'García López',
    dorsal: 13,
    position: positionById(1),
    team: 1,
    photo: null,
  },
  {
    id: '3',
    name: 'Mateo',
    surname: 'Sánchez Gil',
    dorsal: 2,
    position: positionById(2),
    team: 1,
    photo: null,
  },
  {
    id: '4',
    name: 'Daniel',
    surname: 'Pérez Mora',
    dorsal: 4,
    position: positionById(2),
    team: 1,
    photo: null,
  },
  {
    id: '5',
    name: 'Pablo',
    surname: 'Romero Díaz',
    dorsal: 5,
    position: positionById(2),
    team: 1,
    photo: null,
  },
  {
    id: '6',
    name: 'Álvaro',
    surname: 'Torres Vega',
    dorsal: 8,
    position: positionById(3),
    team: 1,
    photo: null,
  },
  {
    id: '7',
    name: 'Adrián',
    surname: 'Navarro Cano',
    dorsal: 10,
    position: positionById(3),
    team: 1,
    photo: null,
  },
  {
    id: '8',
    name: 'Diego',
    surname: 'Molina Ortiz',
    dorsal: 9,
    position: positionById(4),
    team: 1,
    photo: null,
  },
  {
    id: '9',
    name: 'Iván',
    surname: 'Ramos Serrano',
    dorsal: 11,
    position: positionById(4),
    team: 1,
    photo: null,
  },
  {
    id: '10',
    name: 'Javier',
    surname: 'Ortega Blanco',
    dorsal: null,
    position: positionById(5),
    team: 1,
    photo: null,
  },
  {
    id: '11',
    name: 'Carlos',
    surname: 'Delgado Rubio',
    dorsal: null,
    position: positionById(6),
    team: 1,
    photo: null,
  },
];

@Injectable({ providedIn: 'root' })
export class PlayersStore {
  readonly players = signal<Player[]>(INITIAL_PLAYERS);

  add(name: string, surname: string, positionId: number, dorsal: number | null): void {
    this.players.update((players) => [
      ...players,
      {
        id: crypto.randomUUID(),
        name,
        surname,
        position: positionById(positionId),
        team: 1,
        dorsal,
        photo: null,
      },
    ]);
  }

  updateDorsal(playerId: string, dorsal: number | null): void {
    this.players.update((players) =>
      players.map((player) => (player.id === playerId ? { ...player, dorsal } : player)),
    );
  }
}
