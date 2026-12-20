import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  type LucideIcon,
} from "lucide-react";
import type { Item } from "../business";

export type ReportTask = {
  record: Item;
  name: string;
  detail: string;
  action: string;
  urgent?: boolean;
  amount?: string;
};

type Group = {
  label: string;
  icon: LucideIcon;
  tasks: ReportTask[];
};

function TaskGroup({
  group,
  open,
}: {
  group: Group;
  open: (row: Item) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { icon: Icon, tasks, label } = group;
  return (
    <section className="dashboard-panel dashboard-task-group">
      <h4>
        <Icon size={18} /> {label} <span>{tasks.length}</span>
      </h4>
      {(expanded ? tasks : tasks.slice(0, 3)).map((task) => (
        <button
          type="button"
          className="dashboard-task"
          key={task.record.id}
          onClick={() => open(task.record)}
        >
          <span>
            <b>{task.name}</b>
            <span className={task.urgent ? "dashboard-late" : undefined}>
              {task.detail}
            </span>
            {task.amount && <b>{task.amount}</b>}
          </span>
          <span className="dashboard-task-action">
            {task.action}
            <ChevronRight size={16} />
          </span>
        </button>
      ))}
      {tasks.length > 3 && (
        <button
          type="button"
          className="dashboard-task-more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Ver menos" : "Ver los " + tasks.length + " pendientes"}
          <ChevronDown size={16} />
        </button>
      )}
    </section>
  );
}

export function ReportTasks({
  groups,
  open,
  empty,
  heading,
}: {
  groups: Group[];
  open: (row: Item) => void;
  empty: string;
  heading: string;
}) {
  const pending = groups.filter((group) => group.tasks.length);
  if (!pending.length)
    return (
      <p className="dashboard-clear">
        <CircleCheck size={18} /> {empty}
      </p>
    );
  return (
    <section className="dashboard-tasks">
      <h3>{heading}</h3>
      <div className="dashboard-task-grid">
        {pending.map((group) => (
          <TaskGroup key={group.label} group={group} open={open} />
        ))}
      </div>
    </section>
  );
}
