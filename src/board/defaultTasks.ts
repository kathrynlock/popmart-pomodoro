import type { Task } from '../state/types';

export const defaultTasks: Task[] = [
  { id: 1, title: 'Sketch the onboarding flow', desc: 'rough out 3 screens', status: 'backlog' },
  { id: 2, title: "Reply to Mia's email", desc: 'about the launch date', status: 'backlog' },
  { id: 3, title: 'Write the blog intro', desc: 'keep it playful', status: 'progress' },
  { id: 4, title: 'Water the plants', desc: '', status: 'progress' },
  { id: 5, title: 'Morning pages', desc: '', status: 'done' },
];
