/**
 * Estimativa de força da senha no navegador (só para orientar quem digita).
 * A regra que vale é a do servidor (PasswordPolicy.java); as duas listas de senhas comuns são iguais.
 */
const COMMON = new Set([
  "12345678", "123456789", "1234567890", "password", "password1", "senha123", "senha1234",
  "qwerty123", "qwertyuiop", "11111111", "00000000", "abc12345", "iloveyou", "admin123",
  "brasil123", "mudar123", "trocar123", "welcome1", "123123123", "87654321", "12341234",
  "pulseboard", "pulseboard123", "flamengo", "corinthians", "palmeiras", "princesa", "estrela1",
]);

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string; problem: string | null };

export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < 8) return "Use pelo menos 8 caracteres.";
  if (password.length > 128) return "Use no máximo 128 caracteres.";
  const norm = password.normalize("NFKC").toLowerCase();
  if (COMMON.has(norm)) return "Essa senha é muito comum e aparece em vazamentos.";
  if (new Set(norm).size < 4) return "Varie mais os caracteres (uma frase funciona bem).";
  const user = email.includes("@") ? email.slice(0, email.indexOf("@")).normalize("NFKC").toLowerCase() : "";
  if (user.length >= 4 && norm.includes(user)) return "A senha não pode conter o seu e-mail.";
  return null;
}

export function passwordStrength(password: string, email = ""): Strength {
  if (!password) return { score: 0, label: "", problem: null };
  const problem = passwordProblem(password, email);
  if (problem) return { score: 1, label: "Fraca", problem };
  let points = 0;
  if (password.length >= 12) points++;
  if (password.length >= 16) points++;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  if (classes >= 3) points++;
  if (/\s|-/.test(password) && password.length >= 14) points++; // frases-senha
  const score = (Math.min(4, 2 + Math.floor(points / 1.5)) as Strength["score"]);
  return { score, label: score >= 4 ? "Forte" : score === 3 ? "Boa" : "Razoável", problem: null };
}
