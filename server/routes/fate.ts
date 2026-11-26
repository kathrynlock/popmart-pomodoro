import { createFateFetchHandler } from '@nkzw/fate/server';
import { defineHandler } from 'void';
import { fateServer } from '../fate/server.ts';

// void-fate's defineVoidFateRoute mounts this same handler plus a live bus. The board
// refreshes on load and focus instead, so there is no /fate-live stream.
const handleFate = createFateFetchHandler(fateServer);

export const POST = defineHandler((c) => handleFate(c.req.raw, c));
