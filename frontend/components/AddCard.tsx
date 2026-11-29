"use client";
import { useState, type FormEvent } from "react";
import type { Column } from "@/features/board/model";
import { useCreateTask } from "@/features/board/useCreateTask";

export function AddCard({ boardId, column }: { boardId: string; column: Column }) {
  const [title, setTitle] = useState("");
  const create = useCreateTask(boardId);

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    create.mutate({ id: crypto.randomUUID(), columnId: column.id, title: t });
    setTitle("");
  }

  return (
    <form onSubmit={submit} className="pulse-addcard">
      <label className="sr-only" htmlFor={`add-${column.id}`}>Novo cartão em {column.name}</label>
      <input
        id={`add-${column.id}`}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Novo cartão…"
        maxLength={200}
      />
      {/* antes o botão "Adicionar" estourava a largura da coluna; agora é um botão redondo com nome acessível completo */}
      <button type="submit" className="primary" aria-label={`Adicionar cartão em ${column.name}`} title="Adicionar cartão">
        <span aria-hidden="true">+</span>
      </button>
    </form>
  );
}
