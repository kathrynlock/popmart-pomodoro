import { defineVoidFateRoute } from 'void-fate/server';
import { boardStream } from '../fate/live.ts';
import { fateLive, fateServer } from '../fate/server.ts';

export const { GET, POST } = defineVoidFateRoute(fateServer, fateLive, { stream: boardStream });
