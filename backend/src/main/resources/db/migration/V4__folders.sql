-- v4.2: pastas. Cada pessoa organiza os quadros de que participa nas SUAS pastas
-- (a pasta é pessoal, como o favorito: o mesmo quadro pode estar em pastas diferentes para cada membro).

CREATE TABLE folder (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id),
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('PERSONAL','PROJECT')),
  color_token TEXT NOT NULL DEFAULT 'indigo',
  position TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX ix_folder_user ON folder(user_id, position);
-- Uma única pasta pessoal por pessoa (a que leva o nome dela).
CREATE UNIQUE INDEX ux_folder_personal ON folder(user_id) WHERE kind = 'PERSONAL';

ALTER TABLE board_member ADD COLUMN folder_id TEXT REFERENCES folder(id);
CREATE INDEX ix_member_folder ON board_member(folder_id);

-- Cada usuário existente ganha a pasta com o próprio nome, e os quadros em que já é
-- Proprietário entram nela. Quadros compartilhados ficam sem pasta até a pessoa arquivá-los.
INSERT INTO folder (id, user_id, name, kind, color_token, position, created_at)
SELECT lower(hex(randomblob(16))), id, display_name, 'PERSONAL', 'indigo', 'm', created_at FROM app_user;

UPDATE board_member
SET folder_id = (SELECT f.id FROM folder f WHERE f.user_id = board_member.user_id AND f.kind = 'PERSONAL')
WHERE role = 'OWNER';
