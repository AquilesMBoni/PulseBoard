"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { IconCamera } from "@/components/icons";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import type { Me } from "@/features/board/model";
import { ROLE_LABEL, type Member } from "@/features/team/model";

/** Reduz a foto no navegador (recorte quadrado 160×160, JPEG): o servidor só recebe ~10 KB e nunca a imagem original. */
export async function resizeAvatar(file: File, size = 160): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Escolha uma imagem PNG, JPEG, WebP ou GIF.");
  if (file.size > 8 * 1024 * 1024) throw new Error("A imagem precisa ter no máximo 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Seu navegador não conseguiu processar a imagem.");
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ProfileModal({ me, boardId, myMember, onClose }: { me: Me; boardId: string; myMember?: Member; onClose: () => void }) {
  const qc = useQueryClient();
  const { announce } = useAnnouncer();
  const [name, setName] = useState(me.displayName);
  const [avatar, setAvatar] = useState<string | null>(me.avatar ?? null);
  const [title, setTitle] = useState(myMember?.title ?? "");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = useMutation({
    mutationFn: async () => {
      await api<Me>("/users/me", { method: "PATCH", body: JSON.stringify({ displayName: name.trim(), avatar: avatar ?? "" }) });
      if (myMember && (title.trim() || null) !== (myMember.title ?? null)) {
        await api(`/boards/${boardId}/members/${me.id}`, { method: "PATCH", body: JSON.stringify({ title: title.trim() }) });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["team", boardId] });
      announce("Perfil atualizado.");
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível salvar o perfil."),
  });

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setError("");
      setAvatar(await resizeAvatar(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Imagem inválida.");
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("O nome não pode ficar vazio.");
    save.mutate();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="profile-title" onClick={onClose}>
      <form className="modal-panel profile-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 id="profile-title">Seu perfil</h2>
        <div className="profile-modal__photo">
          <Avatar id={me.id} name={name || me.displayName} src={avatar} size={112} />
          <div className="profile-modal__photo-actions">
            <button type="button" onClick={() => fileRef.current?.click()}>
              <IconCamera width={16} height={16} /> {avatar ? "Trocar foto" : "Enviar foto"}
            </button>
            {avatar && <button type="button" onClick={() => setAvatar(null)}>Remover foto</button>}
            <p className="field-hint">A foto é recortada em quadrado e reduzida no seu navegador antes de enviar.</p>
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1}
            aria-label="Escolher foto de perfil" onChange={pick} />
        </div>
        <label className="field"><span>Nome de exibição</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
        </label>
        <label className="field"><span>E-mail</span>
          <input value={me.email} readOnly aria-readonly="true" />
        </label>
        {myMember && (
          <label className="field"><span>Seu cargo neste quadro <span className="muted-text">({ROLE_LABEL[myMember.role]})</span></span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Ex.: Designer de Produto" />
          </label>
        )}
        {error && <p role="alert" className="auth-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="submit" className="primary" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar perfil"}</button>
        </div>
      </form>
    </div>
  );
}
