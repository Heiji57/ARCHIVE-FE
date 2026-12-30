import type { Todo } from "../model/types";

/** 할 일을 끝낸 날로 칠 날짜. 여러 날 할 일은 끝낸 날, 나머지는 그 할 일의 날짜. 안 끝났으면 null. */
export function doneDateKey(todo: Todo): string | null {
  if (todo.status !== "done") return null;
  if (todo.dueDate && todo.dueDate > todo.dateKey) return todo.completedAt ? todo.completedAt.slice(0, 10) : todo.dueDate;
  return todo.dateKey;
}

export const doneOn = (todo: Todo, dateKey: string): boolean => doneDateKey(todo) === dateKey;
