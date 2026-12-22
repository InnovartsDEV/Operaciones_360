import { Injectable } from '@nestjs/common';
import {
  filter,
  interval,
  map,
  merge,
  Observable,
  startWith,
  Subject,
} from 'rxjs';

type RoutedEvent =
  | { kind: 'delivery-proposal-updated'; organizationId: string }
  | { kind: 'client-notification'; userIds: string[] };

const HEARTBEAT_INTERVAL_MS = 20_000;

@Injectable()
export class RealtimeEventsService {
  private readonly events$ = new Subject<RoutedEvent>();

  publishDeliveryProposalUpdate(organizationId: string): void {
    this.events$.next({ kind: 'delivery-proposal-updated', organizationId });
  }

  publishClientNotification(userIds: readonly string[]): void {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return;
    this.events$.next({ kind: 'client-notification', userIds: unique });
  }

  streamDeliveryProposalUpdates(
    organizationId: string,
  ): Observable<MessageEvent> {
    return this.withHeartbeat(
      this.events$.pipe(
        filter(
          (event) =>
            event.kind === 'delivery-proposal-updated' &&
            event.organizationId === organizationId,
        ),
        map(() =>
          this.sseMessage('delivery-proposals', {
            type: 'delivery-proposals',
          }),
        ),
      ),
    );
  }

  streamClientNotifications(userId: string): Observable<MessageEvent> {
    return this.withHeartbeat(
      this.events$.pipe(
        filter(
          (event) =>
            event.kind === 'client-notification' &&
            event.userIds.includes(userId),
        ),
        map(() =>
          this.sseMessage('client-notification', {
            type: 'client-notification',
          }),
        ),
      ),
    );
  }

  private withHeartbeat(
    events: Observable<MessageEvent>,
  ): Observable<MessageEvent> {
    return merge(
      events,
      interval(HEARTBEAT_INTERVAL_MS).pipe(
        map(() => this.sseMessage('ping', { type: 'ping' })),
      ),
    ).pipe(startWith(this.sseMessage('ping', { type: 'ping' })));
  }

  private sseMessage(event: string, payload: unknown): MessageEvent {
    return { type: event, data: JSON.stringify(payload) } as MessageEvent;
  }
}
