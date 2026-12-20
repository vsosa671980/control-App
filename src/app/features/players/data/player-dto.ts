/** Formas tal cual las devuelve/espera la API (`AppControl.Application.Players.PlayerContracts`). */

export interface PlayerDto {
  id: number;
  name: string;
  surname: string;
  positionId: number;
  positionName: string;
  dorsal: number | null;
  photoUrl: string | null;
  state: 'active' | 'inactive';
}

export interface CreatePlayerRequest {
  name: string;
  surname: string;
  positionId: number;
  dorsal: number | null;
  photoUrl: string | null;
}

export interface UpdatePlayerRequest {
  name: string;
  surname: string;
  positionId: number;
  dorsal: number | null;
  photoUrl: string | null;
  state: 'active' | 'inactive';
}
