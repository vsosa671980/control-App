import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { groupByPosition } from '../../../../players/domains/group-by-position';
import { Player } from '../../../../players/domains/models/player';
import { POSITIONS, Position } from '../../../../players/domains/models/position';
import { CHANGEABLE_POSITION_IDS } from '../../../domains/change-position';
import { formatClock, playedSeconds } from '../../../domains/played-time';
import { positionInMatch } from '../../../domains/position-in-match';
import { MatchesStore } from '../../../state/matches-store';

const POSITION_ORDER = [1, 2, 3, 4, 7, 5, 6]
  .map((id) => POSITIONS.find((position) => position.id === id))
  .filter((position) => position !== undefined);

/** Posiciones a las que se puede mover a un jugador durante el partido. */
const CHANGEABLE_POSITIONS = POSITIONS.filter((position) =>
  CHANGEABLE_POSITION_IDS.includes(position.id),
);

interface PlayerRow {
  player: Player;
  /** Posición vigente en este partido, no la de plantilla. */
  position: Position;
}

@Component({
  selector: 'app-match-record-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './match-record-page.html',
  styleUrl: './match-record-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchRecordPage {
  private readonly matchesStore = inject(MatchesStore);
  private readonly matchId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: NaN },
  );
  /** Se actualiza cada segundo; el tiempo se recalcula desde los registros, no se acumula. */
  private readonly now = signal(new Date());

  protected readonly matchStatus = this.matchesStore.status;
  protected readonly match = computed(() => {
    const match = this.matchesStore.matches().find((item) => item.id === this.matchId());
    return match?.state === 'in_progress' ? match : undefined;
  });
  protected readonly changeablePositions = CHANGEABLE_POSITIONS;
  /** Jugadores con su posición en el partido, agrupados por esa posición. */
  protected readonly groups = computed(() => {
    const match = this.match();
    if (!match) {
      return [];
    }
    const events = this.matchesStore.events();
    const rows = match.team.players.map<PlayerRow>((player) => ({
      player,
      position: positionInMatch(player, match.id, events),
    }));
    const byId = new Map(rows.map((row) => [row.player.id, row]));
    return groupByPosition(
      rows.map((row) => ({ ...row.player, position: row.position })),
      POSITION_ORDER,
    ).map((group) => ({
      position: group.position,
      players: group.players.flatMap((player) => byId.get(player.id) ?? []),
    }));
  });
  /** Evento de inicio del partido; sin él no se puede calcular ningún tiempo. */
  protected readonly startEvent = computed(() =>
    this.matchesStore
      .events()
      .find((event) => event.matchId === this.match()?.id && event.type === 'start'),
  );
  protected readonly matchClock = computed(() => {
    const start = this.startEvent();
    if (!start) {
      return formatClock(0);
    }
    return formatClock((this.now().getTime() - Date.parse(start.timestamp)) / 1000);
  });

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected canChangePosition(row: PlayerRow): boolean {
    return CHANGEABLE_POSITION_IDS.includes(row.position.id);
  }

  protected changePosition(player: Player, select: HTMLSelectElement): void {
    const matchId = this.matchId();
    try {
      this.matchesStore.changePlayerPosition(matchId, player.id, Number(select.value));
    } catch (error) {
      console.error('No se ha podido cambiar la posición:', error);
      return;
    }
    // La fila cambia de grupo y se vuelve a crear: devolvemos el foco a su selector.
    setTimeout(() => document.getElementById(`position-${player.id}`)?.focus());
  }

  protected seconds(player: Player): number {
    return playedSeconds(this.matchesStore.timeRecords(), this.matchId(), player.id, this.now());
  }

  protected clock(player: Player): string {
    return formatClock(this.seconds(player));
  }

  protected spoken(player: Player): string {
    const total = this.seconds(player);
    return `Tiempo de juego: ${Math.floor(total / 60)} minutos ${total % 60} segundos`;
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
