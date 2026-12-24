import { defineVoidFateLiveRoute } from 'void-fate/server';
import { boardStream } from '../fate/live.ts';

export const { GET, POST } = defineVoidFateLiveRoute(boardStream);
