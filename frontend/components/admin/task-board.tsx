"use client";

import { useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { linkLabel, Progress, REPEAT_LABEL, STATUS_LABEL, when } from "@/components/admin/tasks";
import { TASK_STATUSES, type Task, type TaskStatus } from "@/lib/admin/client";

/**
 * Four columns, one per status. A card is dragged to change it; on a
 * phone, where dragging does not work, the card opens and the status is
 * one tap in the drawer.
 */
export function TaskBoard({
  tasks,
  onMove,
  onOpen,
}: {
  tasks: Task[];
  onMove: (t: Task, status: TaskStatus) => void;
  onOpen: (t: Task) => void;
}) {
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-4">
      {TASK_STATUSES.map((status) => {
        const cards = tasks.filter((t) => t.status === status);
        return (
          <section
            key={status}
            aria-label={STATUS_LABEL[status]}
            onDragOver={(e) => {
              if (dragging === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setOver(status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const task = tasks.find((t) => t.id === dragging);
              if (task) onMove(task, status);
              setDragging(null);
            }}
            className={`flex min-h-40 flex-col rounded-[6px] border bg-[var(--panel)] transition-colors ${
              over === status
                ? "border-[var(--link)] bg-[color-mix(in_oklab,var(--link)_6%,var(--panel))]"
                : "border-[var(--hairline)]"
            }`}
          >
            <header className="flex items-baseline justify-between border-b border-[var(--hairline)] px-4 py-3">
              <h2 className="panel-title">{STATUS_LABEL[status]}</h2>
              <span className="text-xs tabular-nums text-[var(--fg-faint)]">{cards.length}</span>
            </header>
            <ul className="flex flex-1 flex-col gap-2 p-2">
              {cards.map((t) => (
                <Card
                  key={t.id}
                  task={t}
                  dragging={dragging === t.id}
                  onDragStart={() => setDragging(t.id)}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  onOpen={() => onOpen(t)}
                />
              ))}
              {cards.length === 0 && (
                <li className="flex flex-1 items-center justify-center px-3 py-6 text-center text-xs text-[var(--fg-faint)]">
                  {status === "done" ? "Nothing finished this month" : "Empty"}
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Card({
  task,
  dragging,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  task: Task;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  const isDone = !!task.done_at;
  const w = task.due_on && !isDone ? when(task.due_on) : null;
  const link = linkLabel(task);
  const checked = task.checklist.filter((i) => i.done).length;

  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(task.id));
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`cursor-grab rounded-[4px] border border-[var(--hairline)] bg-[var(--ground)] active:cursor-grabbing ${
        dragging ? "opacity-40" : ""
      } ${task.priority === "high" && !isDone ? "border-l-2 border-l-[var(--color-signal)]" : ""}`}
    >
      <button type="button" onClick={onOpen} className="block w-full px-3 py-2.5 text-left">
        <span
          className={`block text-sm leading-snug ${
            isDone ? "text-[var(--fg-faint)] line-through" : "hover:text-[var(--link)]"
          }`}
        >
          {task.title}
        </span>
        <span className="mt-1 block truncate text-xs text-[var(--fg-faint)]">
          <ClientMark id={task.client_id} name={task.client} size="xs" className="mr-1.5" />
          {link || "Not linked"}
        </span>
        {task.progress > 0 && !isDone && (
          <span className="mt-2 flex items-center gap-2 text-xs text-[var(--fg-faint)]">
            <Progress value={task.progress} className="flex-1" />
            <span className="tabular-nums">{task.progress}%</span>
          </span>
        )}
        {(w || task.checklist.length > 0 || task.repeat) && (
          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--fg-faint)]">
            {w && (
              <span
                className={`font-mono text-[0.75rem] uppercase tracking-[0.12em] ${
                  w.late ? "text-[var(--signal-ink)]" : w.soon ? "text-[var(--link)]" : ""
                }`}
              >
                {w.label}
              </span>
            )}
            {task.checklist.length > 0 && (
              <span>
                {checked}/{task.checklist.length}
              </span>
            )}
            {task.repeat && <span>↻ {REPEAT_LABEL[task.repeat]}</span>}
          </span>
        )}
      </button>
    </li>
  );
}
