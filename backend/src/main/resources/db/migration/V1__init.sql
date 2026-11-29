CREATE TABLE app_user (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  theme_pref TEXT NOT NULL DEFAULT 'AUTO',
  created_at INTEGER NOT NULL
);

CREATE TABLE board (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_user(id),
  name TEXT NOT NULL,
  key TEXT NOT NULL,
  next_task_number INTEGER NOT NULL DEFAULT 1,
  favorite INTEGER NOT NULL DEFAULT 0,
  archived_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX ix_board_owner ON board(owner_id);

CREATE TABLE board_column (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  name TEXT NOT NULL,
  position TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('TODO','DOING','DONE')),
  wip_limit INTEGER CHECK (wip_limit IS NULL OR wip_limit > 0),
  deleted_at INTEGER,
  version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE task (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  column_id TEXT NOT NULL REFERENCES board_column(id),
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description_md TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW','MEDIUM','HIGH','URGENT')),
  due_date TEXT,
  estimate_minutes INTEGER,
  position TEXT NOT NULL,
  started_at INTEGER,
  completed_at INTEGER,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX ux_task_number ON task(board_id, number);
CREATE INDEX ix_task_col_pos ON task(column_id, position) WHERE deleted_at IS NULL;

CREATE TABLE label (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  name TEXT NOT NULL,
  color_token TEXT NOT NULL
);

CREATE TABLE task_label (
  task_id TEXT NOT NULL REFERENCES task(id),
  label_id TEXT NOT NULL REFERENCES label(id),
  PRIMARY KEY (task_id, label_id)
);

CREATE TABLE subtask (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES task(id),
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL
);

CREATE TABLE activity_log (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  task_id TEXT,
  actor_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX ix_activity_task ON activity_log(task_id, created_at);

CREATE TABLE focus_session (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id),
  task_id TEXT NOT NULL REFERENCES task(id),
  kind TEXT NOT NULL CHECK (kind IN ('POMODORO','STOPWATCH')),
  planned_seconds INTEGER,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  duration_seconds INTEGER
);
CREATE UNIQUE INDEX ux_focus_active ON focus_session(user_id) WHERE ended_at IS NULL;
