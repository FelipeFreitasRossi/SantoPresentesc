import { useState, type FormEvent } from "react";

import { Button } from "../components/ui";
import { useAuth } from "../lib/auth";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) return setError("Informe e-mail e senha.");
    setBusy(true);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err?.message ?? "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-art">
        <img src="/logo-light.png" alt="SantoPresentesc" />
        <p>“Tudo para a maior glória de Deus.”</p>
      </div>
      <form className="login-card" onSubmit={submit} noValidate>
        <span className="eyebrow">ÁREA RESTRITA</span>
        <h1>Painel da loja</h1>
        <p className="muted">Entre com a conta de administrador para gerenciar pedidos, produtos e clientes.</p>
        <label className="field">
          <span className="field-label">E-mail</span>
          <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span className="field-label">Senha</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div className="form-err">{error}</div>}
        <Button type="submit" loading={busy} className="btn-block">
          Entrar
        </Button>
        <p className="login-help">
          Ainda não tem administrador? No backend, rode <code>python -m scripts.create_admin email "Nome" "Senha"</code>.
        </p>
      </form>
    </div>
  );
}
