"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { sendMagicLinkAction } from "@/app/actions/auth";
import { useCaptcha } from "@/components/ui/CaptchaProvider";
import Link from "next/link";
import { ArrowRight, Mail, AlertTriangle, CheckCircle2 } from "lucide-react";
import styles from "./SignInForm.module.css";

function TokenError() {
  const searchParams = useSearchParams();
  if (searchParams.get("error") !== "invalid-token") return null;
  return (
    <div className={styles.alert}>
      <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
      <div>
        <strong className="block font-semibold">Enlace expirado o ya utilizado</strong>
        <span>Ingresa tu correo para pedir un enlace nuevo.</span>
      </div>
    </div>
  );
}

export default function SignInForm({
  openRegistration: _openRegistration,
  redirect,
}: {
  openRegistration: boolean;
  redirect?: string;
}) {
  const [identifier, setIdentifier] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [missingAccount, setMissingAccount] = useState(false);
  const [authFailed, setAuthFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { runWithCaptcha } = useCaptcha();
  const registerHref = identifier.includes("@")
    ? `/auth/register?email=${encodeURIComponent(identifier.trim())}`
    : "/auth/register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAuthFailed(false);
    setMissingAccount(false);
    setLoading(true);

    let result;
    try {
      result = await runWithCaptcha("signin", (token) =>
        sendMagicLinkAction(identifier, redirect, token)
      );
    } catch (reason) {
      setLoading(false);
      setError(reason instanceof Error ? reason.message : "Error en verificación de seguridad");
      return;
    }

    setLoading(false);
    if (result.error === "account_missing") {
      setMissingAccount(true);
    } else if (result.error === "auth_failed") {
      setAuthFailed(true);
    } else if (result.success) {
      setSubmitted(true);
    } else {
      setError(result.error ?? "Ocurrió un error inesperado al procesar la solicitud.");
    }
  };

  return (
    <div className={styles.stage}>
      <div className={styles.card}>
        <Suspense>
          <TokenError />
        </Suspense>

        {submitted ? (
          <>
            <div className={styles.pill}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Revisa tu correo</span>
            </div>
            <h2 className={styles.title}>
              Enlace <span className={styles.serif}>enviado</span>
            </h2>
            <p className={styles.note}>
              Hemos enviado un enlace de inicio de sesión a <strong>{identifier}</strong>. Ábrelo
              para entrar directo a tus encuentros.
            </p>
            <div className={styles.footer}>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setIdentifier("");
                }}
                className={styles.link}
              >
                Usar otro correo
              </button>
              <Link href="/" className={styles.link}>
                Volver al inicio
              </Link>
            </div>
          </>
        ) : missingAccount ? (
          <>
            <h2 className={styles.title}>
              Te estamos <span className={styles.serif}>esperando</span>
            </h2>
            <p className={styles.note}>
              Detectamos que aún no te has unido a Invita. Para participar de nuestros eventos debes
              crear tu cuenta «
              <Link href={registerHref} className={styles.here}>
                aquí
              </Link>
              ».
            </p>
            <Link href={registerHref} className={styles.submit}>
              Crear tu cuenta
            </Link>
            <div className={styles.footer}>
              <button
                type="button"
                onClick={() => setMissingAccount(false)}
                className={styles.link}
              >
                Usar otro correo
              </button>
            </div>
          </>
        ) : authFailed ? (
          <>
            <div className={styles.pill}>
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Acceso restringido</span>
            </div>
            <h2 className={styles.title}>
              Cuenta no <span className={styles.serif}>registrada</span>
            </h2>
            <p className={styles.note}>
              Esa cuenta no está registrada. Puedes crear una cuenta de participante para confirmar
              asistencia. Organizar eventos queda reservado al anfitrión.
            </p>
            <button
              type="button"
              onClick={() => {
                setAuthFailed(false);
                setIdentifier("");
              }}
              className={styles.submit}
            >
              Intentar con otra cuenta
            </button>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <h1 className={styles.title}>
              Te damos la <span className={styles.serif}>bienvenida</span>
            </h1>
            <p className={styles.description}>
              Ingresa tu correo y te enviaremos un enlace mágico para entrar directo a tus
              encuentros.
            </p>

            {error && <div className={styles.alert}>{error}</div>}

            <div className={styles.group}>
              <label className={styles.label} htmlFor="sign-in-email">
                Tu correo electrónico
              </label>
              <div className={styles.field}>
                <input
                  id="sign-in-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="nombre@comunidad.cl"
                  className={styles.input}
                />
                <Mail className={styles.icon} size={18} strokeWidth={2} />
              </div>
            </div>

            <button type="submit" disabled={loading} className={styles.submit}>
              <span>{loading ? "Enviando enlace..." : "Continuar con Enlace Mágico"}</span>
              <ArrowRight className={styles.arrow} size={16} strokeWidth={2.5} />
            </button>

            <div className={styles.footer}>
              <span>¿Aún no tienes cuenta?</span>
              <Link href="/auth/register" className={styles.link}>
                Crear cuenta aquí
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
