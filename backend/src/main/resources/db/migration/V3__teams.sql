-- v4: equipes. Quadros passam a ser compartilhados por membros com papéis (permissões) e cargos.

CREATE TABLE board_member (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  user_id TEXT NOT NULL REFERENCES app_user(id),
  role TEXT NOT NULL CHECK (role IN ('OWNER','ADMIN','MEMBER','VIEWER')),
  title TEXT,                       -- cargo exibido na equipe (ex.: "Designer de Produto")
  favorite INTEGER NOT NULL DEFAULT 0, -- favorito agora é por pessoa, não por quadro
  chat_read_at INTEGER,
  joined_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX ux_member_board_user ON board_member(board_id, user_id);
CREATE INDEX ix_member_user ON board_member(user_id);

-- Todo quadro existente vira um quadro com um membro: o dono.
INSERT INTO board_member (id, board_id, user_id, role, favorite, joined_at)
SELECT lower(hex(randomblob(16))), id, owner_id, 'OWNER', favorite, created_at FROM board;

-- Convites para e-mails que ainda não têm conta (aceitos automaticamente no cadastro).
CREATE TABLE board_invite (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN','MEMBER','VIEWER')),
  title TEXT,
  invited_by TEXT NOT NULL REFERENCES app_user(id),
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX ux_invite_board_email ON board_invite(board_id, email);
CREATE INDEX ix_invite_email ON board_invite(email);

-- Chat da equipe (um canal por quadro).
CREATE TABLE board_message (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES board(id),
  author_id TEXT NOT NULL REFERENCES app_user(id),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX ix_message_board ON board_message(board_id, created_at);

-- Notificações pessoais.
CREATE TABLE notification (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id),
  board_id TEXT,
  task_id TEXT,
  actor_id TEXT,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX ix_notification_user ON notification(user_id, created_at);

-- Responsável pelo cartão, foto de perfil e conta demo por navegador.
ALTER TABLE task ADD COLUMN assignee_id TEXT REFERENCES app_user(id);
ALTER TABLE app_user ADD COLUMN avatar TEXT;
ALTER TABLE app_user ADD COLUMN demo_token TEXT;
CREATE INDEX ix_user_demo_token ON app_user(demo_token);
