import { createVoidFateSubscriptionHandler } from 'void-fate/server';
import { defineLiveStream } from 'void/live';
import { fateServer } from './server.ts';

export const boardStream = defineLiveStream({
  id: 'board',
  onSubscribe: createVoidFateSubscriptionHandler(fateServer),
});
