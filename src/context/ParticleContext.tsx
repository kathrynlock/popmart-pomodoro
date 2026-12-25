import { createContext } from 'react';
import type { useParticles } from '../hooks/useParticles';

export const ParticleContext = createContext<ReturnType<typeof useParticles> | null>(null);
