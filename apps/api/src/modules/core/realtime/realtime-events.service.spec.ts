import { Observable } from 'rxjs';
import { RealtimeEventsService } from './realtime-events.service';

function subscribe(observable: Observable<MessageEvent>) {
  const events: MessageEvent[] = [];
  const subscription = observable.subscribe((event) => events.push(event));
  return { events, subscription };
}

describe('RealtimeEventsService', () => {
  it('routes delivery proposal updates only to the matching organization', () => {
    const service = new RealtimeEventsService();
    const orgA = subscribe(service.streamDeliveryProposalUpdates('org-a'));
    const orgB = subscribe(service.streamDeliveryProposalUpdates('org-b'));

    service.publishDeliveryProposalUpdate('org-a');

    expect(
      orgA.events.filter((event) => event.type === 'delivery-proposals'),
    ).toHaveLength(1);
    expect(
      orgB.events.filter((event) => event.type === 'delivery-proposals'),
    ).toHaveLength(0);
    orgA.subscription.unsubscribe();
    orgB.subscription.unsubscribe();
  });

  it('routes client notifications only to the targeted users', () => {
    const service = new RealtimeEventsService();
    const userA = subscribe(service.streamClientNotifications('user-a'));
    const userB = subscribe(service.streamClientNotifications('user-b'));

    service.publishClientNotification(['user-a', 'user-a']);

    expect(
      userA.events.filter((event) => event.type === 'client-notification'),
    ).toHaveLength(1);
    expect(
      userB.events.filter((event) => event.type === 'client-notification'),
    ).toHaveLength(0);
    userA.subscription.unsubscribe();
    userB.subscription.unsubscribe();
  });
});
