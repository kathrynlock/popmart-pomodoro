import { MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';

// With a mouse, a press that moves less than `distance` is a click. By touch, a swipe scrolls, so
// moving something takes a short hold first.
export const useDragSensors = (distance: number) =>
  useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
