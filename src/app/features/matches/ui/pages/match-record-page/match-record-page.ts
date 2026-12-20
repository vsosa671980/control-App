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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { groupByPosition } from '../../../../players/domains/group-by-position';
import { Player } from '../../../../players/domains/models/player';
import { playsOnField } from '../../../../players/domains/plays-on-field';
import { POSITIONS, Position } from '../../../../players/domains/models/position';
import { CHANGEABLE_POSITION_IDS } from '../../../domains/constants';
import { RED_CARD_ID, YELLOW_CARD_ID } from '../../../domains/models/card';
import { latestActiveEvent } from '../../../domains/queries/active-events';
import { matchElapsedSeconds } from '../../../domains/queries/elapsed-time';
import { matchScore } from '../../../domains/queries/match-score';
import { formatClock, playedSeconds } from '../../../domains/queries/played-time';
import { isExpelled, playerMatchStats } from '../../../domains/queries/player-status';
import { positionInMatch } from '../../../domains/queries/position-in-match';
import { MatchesStore } from '../../../state/matches-store';

const POSITION_ORDER = [1, 2, 3, 4, 7, 5, 6]
  .map((id) => POSITIONS.find((position) => position.id === id))
  .filter((position) => position !== undefined);

/** Posiciones a las que se puede mover a un jugador durante el partido. */
const CHANGEABLE_POSITIONS = POSITIONS.filter((position) =>
  CHANGEABLE_POSITION_IDS.includes(position.id),
);

/** Acción pendiente de elegir jugador en el panel de selección. */
type PlayerAction = 'goal' | 'yellow' | 'red';

const ACTION_TITLES: Record<PlayerAction, string> = {
  goal: '¿Quién ha marcado?',
  yellow: '¿Quién ha recibido la tarjeta amarilla?',
  red: '¿Quién ha recibido la tarjeta roja?',
};

/** Qué se anula al tocar una insignia o el botón del gol del rival. */
type VoidKind = 'goal' | 'yellow' | 'red' | 'opponent' | 'change';

/** Anulación pendiente de confirmar, o finalización del partido pendiente de confirmar. */
interface VoidTarget {
  eventId: number | null;
  description: string;
}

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
  private readonly router = inject(Router);
  private readonly matchesStore = inject(MatchesStore);
  private readonly matchId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: NaN },
  );
  /** Se actualiza cada segundo; el tiempo se recalcula desde los eventos, no se acumula. */
  private readonly now = signal(new Date());

  protected readonly matchStatus = this.matchesStore.status;
  protected readonly storageError = this.matchesStore.error;
  protected readonly syncStatus = this.matchesStore.syncStatus;
  protected sync(): void { this.matchesStore.sync(); }
  protected readonly match = computed(() => {
    const match = this.matchesStore.matches().find((item) => item.id === this.matchId());
    return match?.state === 'in_progress' || match?.state === 'half_time' ? match : undefined;
  });
  protected readonly onHalfTime = computed(() => this.match()?.state === 'half_time');
  protected readonly score = computed(() => matchScore(this.matchesStore.events(), this.matchId()));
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
  protected readonly matchClock = computed(() =>
    formatClock(matchElapsedSeconds(this.matchesStore.events(), this.matchId(), this.now())),
  );
  protected readonly phase = computed(() => {
    if (this.onHalfTime()) {
      return 'Descanso';
    }
    const hasResumed = this.matchesStore
      .events()
      .some((event) => event.matchId === this.matchId() && event.type === 'resume');
    return hasResumed ? '2ª parte' : '1ª parte';
  });

  /** Acción abierta en el panel de selección de jugador, o null si está cerrado. */
  protected readonly pendingAction = signal<PlayerAction | null>(null);
  /** Anulación pendiente de confirmar, o null si no hay ninguna. */
  protected readonly pendingVoid = signal<VoidTarget | null>(null);
  /** Confirmación pendiente de finalizar el partido. */
  protected readonly pendingEnd = signal(false);
  /** Mensaje de error de la última acción rechazada por las reglas del partido. */
  protected readonly actionError = signal('');
  protected readonly panelTitle = computed(() => {
    const action = this.pendingAction();
    return action ? ACTION_TITLES[action] : '';
  });
  /** Jugadores elegibles para la acción abierta: los goles, solo para quien está en el campo. */
  protected readonly panelPlayers = computed(() => {
    const action = this.pendingAction();
    if (!action) {
      return [];
    }
    const rows = this.groups().flatMap((group) => group.players);
    return rows.filter((row) =>
      action === 'goal'
        ? playsOnField(row.position) && !this.isPlayerExpelled(row.player)
        : this.canChangePosition(row) && !this.isPlayerExpelled(row.player),
    );
  });

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected canChangePosition(row: PlayerRow): boolean {
    return CHANGEABLE_POSITION_IDS.includes(row.position.id) && !this.isPlayerExpelled(row.player);
  }

  protected isPlayerExpelled(player: Player): boolean {
    return isExpelled(this.matchesStore.events(), this.matchId(), player.id);
  }

  protected stats(player: Player) {
    return playerMatchStats(this.matchesStore.events(), this.matchId(), player.id);
  }

  protected pauseMatch(): void {
    this.runAction(() => this.matchesStore.pause(this.matchId()));
  }

  protected resumeMatch(): void {
    this.runAction(() => this.matchesStore.resume(this.matchId()));
  }

  protected opponentGoal(): void {
    this.runAction(() => this.matchesStore.recordOpponentGoal(this.matchId()));
  }

  private runAction(action: () => void): void {
    try { action(); this.actionError.set(''); }
    catch (error) { this.actionError.set(error instanceof Error ? error.message : 'No se pudo guardar la acción.'); }
  }

  protected readonly hasOpponentGoals = computed(() => this.score().opponent > 0);

  protected openPanel(action: PlayerAction, trigger: HTMLElement): void {
    this.pendingVoid.set(null);
    this.pendingEnd.set(false);
    this.actionError.set('');
    this.panelTrigger = trigger;
    this.pendingAction.set(action);
    setTimeout(() => document.getElementById('player-panel')?.focus());
  }

  protected closePanel(): void {
    this.pendingAction.set(null);
    this.pendingVoid.set(null);
    this.pendingEnd.set(false);
    this.restoreFocus();
  }

  protected askEnd(trigger: HTMLElement): void {
    this.pendingAction.set(null);
    this.pendingVoid.set(null);
    this.actionError.set('');
    this.panelTrigger = trigger;
    this.pendingEnd.set(true);
    setTimeout(() => document.getElementById('player-panel')?.focus());
  }

  protected confirmEnd(): void {
    const matchId = this.matchId();
    try {
      this.matchesStore.end(matchId);
    } catch (error) {
      console.error('No se ha podido finalizar el partido:', error);
      this.actionError.set('No se ha podido finalizar el partido.');
      this.closePanel();
      return;
    }
    this.pendingEnd.set(false);
    void this.router.navigate(['/partidos', matchId, 'informe']);
  }

  /** Último cambio de posición activo del jugador, si lo hay. */
  protected lastChangeOf(player: Player): number | null {
    const change = latestActiveEvent(
      this.matchesStore.events(),
      this.matchId(),
      (event) => event.type === 'position_change' && event.playerId === player.id,
    );
    return change?.id ?? null;
  }

  /** Devuelve el foco al botón que abrió el panel; si ya no existe, al botón principal. */
  private restoreFocus(): void {
    setTimeout(() => {
      const trigger = this.panelTrigger;
      const target =
        trigger && trigger.isConnected ? trigger : document.querySelector('.action-wide');
      (target as HTMLElement | null)?.focus();
    });
  }

  /** Pide confirmación para anular el último evento activo de ese tipo. */
  protected askVoid(kind: VoidKind, player: Player | null, trigger: HTMLElement): void {
    const events = this.matchesStore.events();
    const matchId = this.matchId();
    const target = latestActiveEvent(events, matchId, (event) => {
      switch (kind) {
        case 'goal':
          return event.type === 'goal' && event.playerId === player?.id;
        case 'opponent':
          return event.type === 'opponent_goal';
        case 'change':
          return event.type === 'position_change' && event.playerId === player?.id;
        default:
          return (
            event.type === 'card' &&
            event.playerId === player?.id &&
            event.cardId === (kind === 'red' ? RED_CARD_ID : YELLOW_CARD_ID)
          );
      }
    });
    if (!target) {
      return;
    }
    const who = player ? ` de ${player.name}` : '';
    const descriptions: Record<VoidKind, string> = {
      goal: `el último gol${who}`,
      yellow: `la última tarjeta amarilla${who}`,
      red: `la tarjeta roja${who}`,
      opponent: 'el último gol del rival',
      change: `el último cambio de posición${who}`,
    };
    this.pendingAction.set(null);
    this.pendingEnd.set(false);
    this.actionError.set('');
    this.panelTrigger = trigger;
    this.pendingVoid.set({ eventId: target.id, description: descriptions[kind] });
    setTimeout(() => document.getElementById('player-panel')?.focus());
  }

  protected confirmVoid(): void {
    const target = this.pendingVoid();
    if (!target || target.eventId === null) {
      return;
    }
    try {
      this.matchesStore.voidEvent(this.matchId(), target.eventId);
    } catch (error) {
      console.error('No se ha podido anular:', error);
      this.actionError.set(error instanceof Error ? error.message : 'No se ha podido anular.');
    }
    this.closePanel();
  }

  protected choosePlayer(player: Player): void {
    const action = this.pendingAction();
    if (!action) {
      return;
    }
    try {
      if (action === 'goal') {
        this.matchesStore.recordGoal(this.matchId(), player.id);
      } else {
        this.matchesStore.recordCard(
          this.matchId(),
          player.id,
          action === 'red' ? RED_CARD_ID : YELLOW_CARD_ID,
        );
      }
    } catch (error) {
      console.error('No se ha podido anotar la acción:', error);
      this.actionError.set(error instanceof Error ? error.message : 'No se pudo guardar la acción.');
    }
    this.closePanel();
  }

  private panelTrigger: HTMLElement | null = null;

  protected changePosition(player: Player, select: HTMLSelectElement): void {
    const matchId = this.matchId();
    try {
      this.matchesStore.changePlayerPosition(matchId, player.id, Number(select.value));
    } catch (error) {
      console.error('No se ha podido cambiar la posición:', error);
      this.actionError.set(error instanceof Error ? error.message : 'No se pudo guardar la acción.');
      select.value = String(positionInMatch(player, matchId, this.matchesStore.events()).id);
      return;
    }
    // La fila cambia de grupo y se vuelve a crear: devolvemos el foco a su selector.
    setTimeout(() => document.getElementById(`position-${player.id}`)?.focus());
  }

  protected pluralOf(count: number, one: string, many: string): string {
    return `${count} ${count === 1 ? one : many}`;
  }

  protected seconds(player: Player): number {
    return playedSeconds(player, this.matchId(), this.matchesStore.events(), this.now());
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
