/** Formas tal cual las devuelve/espera la API (`AppControl.Application.MatchTemplates.MatchTemplateContracts`). */

export interface MatchTemplateDto {
  id: number;
  name: string;
  address: string | null;
  durationMin: number;
}

export interface SaveMatchTemplateRequest {
  name: string;
  address: string | null;
  durationMin: number;
}
