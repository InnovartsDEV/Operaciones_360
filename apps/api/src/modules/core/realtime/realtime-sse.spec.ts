import { INestApplication, type ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { get as httpGet, type ClientRequest, type Server } from 'http';
import type { AddressInfo } from 'net';
import { OrganizationModuleGuard } from '../../../common/decorators/requires-module.decorator';
import { RealtimeEventsService } from './realtime-events.service';

jest.mock(
  '../../yms/delivery-proposals/application/delivery-proposals.service',
  () => ({ DeliveryProposalsService: class DeliveryProposalsService {} }),
);
jest.mock(
  '../../pom/client-portal/application/client-portal-notifications.service',
  () => ({
    ClientPortalNotificationsService: class ClientPortalNotificationsService {},
  }),
);
jest.mock('@thallesp/nestjs-better-auth', () => {
  const { createParamDecorator } =
    jest.requireActual<typeof import('@nestjs/common')>('@nestjs/common');
  const noopDecorator = () => () => undefined;
  return {
    Session: createParamDecorator(
      (_data: unknown, context: ExecutionContext) =>
        context.switchToHttp().getRequest<{ session?: unknown }>().session,
    ),
    MemberHasPermission: noopDecorator,
    RequireActiveOrg: noopDecorator,
    Roles: noopDecorator,
  };
});

type SseFrame = { event: string; data: string };

type SseClient = {
  frames: SseFrame[];
  waitFor: (predicate: (frame: SseFrame) => boolean) => Promise<SseFrame>;
  close: () => void;
};

function parseFrames(raw: string, onFrame: (frame: SseFrame) => void) {
  let event = 'message';
  const data: string[] = [];
  for (const line of raw.split('\n')) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = (colon === -1 ? '' : line.slice(colon + 1)).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  if (data.length > 0) onFrame({ event, data: data.join('\n') });
}

function openSse(baseUrl: string, path: string): Promise<SseClient> {
  return new Promise((resolve, reject) => {
    const frames: SseFrame[] = [];
    const waiters: {
      predicate: (frame: SseFrame) => boolean;
      resolve: (frame: SseFrame) => void;
    }[] = [];
    let buffer = '';

    const acceptFrame = (frame: SseFrame) => {
      frames.push(frame);
      for (const [index, waiter] of waiters.entries()) {
        if (!waiter.predicate(frame)) continue;
        waiters.splice(index, 1);
        waiter.resolve(frame);
        break;
      }
    };

    const waitFor = (predicate: (frame: SseFrame) => boolean) =>
      new Promise<SseFrame>((resolveFrame) => {
        const existing = frames.find(predicate);
        if (existing) {
          resolveFrame(existing);
          return;
        }
        waiters.push({ predicate, resolve: resolveFrame });
      });

    const request: ClientRequest = httpGet(
      new URL(path, baseUrl),
      (response) => {
        if (response.statusCode !== 200) {
          reject(new Error(`Unexpected SSE status ${response.statusCode}`));
          response.resume();
          return;
        }
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          buffer = (buffer + chunk).replace(/\r\n/g, '\n');
          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const rawFrame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            parseFrames(rawFrame, acceptFrame);
            boundary = buffer.indexOf('\n\n');
          }
        });
        resolve({
          frames,
          waitFor,
          close: () => {
            request.destroy();
            response.destroy();
          },
        });
      },
    );
    request.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code !== 'ECONNRESET') reject(error);
    });
  });
}

describe('Realtime SSE endpoints', () => {
  let app: INestApplication;
  let realtime: RealtimeEventsService;
  let baseUrl: string;

  beforeEach(async () => {
    const { DeliveryProposalsController } = jest.requireActual<
      typeof import('../../yms/delivery-proposals/infrastructure/http/delivery-proposals.controller')
    >(
      '../../yms/delivery-proposals/infrastructure/http/delivery-proposals.controller',
    );
    const { DeliveryProposalsService } = jest.requireMock<
      typeof import('../../yms/delivery-proposals/application/delivery-proposals.service')
    >('../../yms/delivery-proposals/application/delivery-proposals.service');
    const { ClientPortalNotificationsController } = jest.requireActual<
      typeof import('../../pom/client-portal/infrastructure/http/client-portal-notifications.controller')
    >(
      '../../pom/client-portal/infrastructure/http/client-portal-notifications.controller',
    );
    const { ClientPortalNotificationsService } = jest.requireMock<
      typeof import('../../pom/client-portal/application/client-portal-notifications.service')
    >(
      '../../pom/client-portal/application/client-portal-notifications.service',
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [
        DeliveryProposalsController,
        ClientPortalNotificationsController,
      ],
      providers: [
        RealtimeEventsService,
        {
          provide: DeliveryProposalsService,
          inject: [RealtimeEventsService],
          useFactory: (events: RealtimeEventsService) => ({
            stream: (organizationId: string) =>
              events.streamDeliveryProposalUpdates(organizationId),
          }),
        },
        {
          provide: ClientPortalNotificationsService,
          inject: [RealtimeEventsService],
          useFactory: (events: RealtimeEventsService) => ({
            stream: (userId: string) =>
              events.streamClientNotifications(userId),
          }),
        },
      ],
    })
      .overrideGuard(OrganizationModuleGuard)
      .useValue({ canActivate: () => true })
      .compile();

    realtime = moduleRef.get(RealtimeEventsService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use((req: { session?: unknown }, _res: unknown, next: () => void) => {
      req.session = {
        session: { activeOrganizationId: 'org-1' },
        user: { id: 'user-1' },
      };
      next();
    });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as Server;
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('streams delivery proposal updates only to the active organization', async () => {
    const stream = await openSse(baseUrl, '/api/delivery-proposals/stream');
    await stream.waitFor((frame) => frame.event === 'ping');

    realtime.publishDeliveryProposalUpdate('org-2');
    realtime.publishDeliveryProposalUpdate('org-1');

    const frame = await stream.waitFor(
      (item) => item.event === 'delivery-proposals',
    );
    expect(JSON.parse(frame.data)).toEqual({ type: 'delivery-proposals' });
    expect(
      stream.frames.filter((item) => item.event === 'delivery-proposals'),
    ).toHaveLength(1);
    stream.close();
  });

  it('streams client portal notifications only to the session user', async () => {
    const stream = await openSse(
      baseUrl,
      '/api/customer-portal/notifications/stream',
    );
    await stream.waitFor((frame) => frame.event === 'ping');

    realtime.publishClientNotification(['user-2']);
    realtime.publishClientNotification(['user-1']);

    const frame = await stream.waitFor(
      (item) => item.event === 'client-notification',
    );
    expect(JSON.parse(frame.data)).toEqual({ type: 'client-notification' });
    expect(
      stream.frames.filter((item) => item.event === 'client-notification'),
    ).toHaveLength(1);
    stream.close();
  });
});
