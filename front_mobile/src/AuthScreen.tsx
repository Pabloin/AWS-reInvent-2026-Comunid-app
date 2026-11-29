import { t, useLanguage } from "./translations";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
} from "lucide-react";
import {
  authErrorMessage,
  completePasswordReset,
  confirmRegistration,
  login,
  register,
  requestPasswordReset,
  resendRegistrationCode,
} from "./auth";

type Mode = "login" | "signup" | "confirm" | "forgot" | "reset";

type Props = {
  brand: ReactNode;
  initialMode: "login" | "signup";
  onAuthenticated: () => void;
  onBack: () => void;
};

export function AuthScreen({
  brand,
  initialMode,
  onAuthenticated,
  onBack,
}: Props) {
  useLanguage();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "login") {
        await login(email, password);
        onAuthenticated();
      } else if (mode === "signup") {
        const complete = await register(name, email, password);
        if (complete) {
          await login(email, password);
          onAuthenticated();
        } else {
          changeMode("confirm");
          setNotice(t("Te enviamos un código para confirmar tu correo."));
        }
      } else if (mode === "confirm") {
        await confirmRegistration(email, code);
        if (password) {
          await login(email, password);
          onAuthenticated();
        } else {
          changeMode("login");
          setNotice(t("Correo confirmado. Iniciá sesión."));
        }
      } else if (mode === "forgot") {
        await requestPasswordReset(email);
        changeMode("reset");
        setNotice(t("Te enviamos un código para restablecer la contraseña."));
      } else {
        await completePasswordReset(email, code, password);
        changeMode("login");
        setPassword("");
        setNotice(t("Contraseña actualizada. Iniciá sesión."));
      }
    } catch (reason) {
      if (
        reason instanceof Error &&
        reason.name === "UserNotConfirmedException"
      )
        changeMode("confirm");
      setError(authErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  const heading =
    mode === "signup" ? (
      <>{t("Empezá tu")}<br />
        <em>{t("aventura")}</em>
      </>
    ) : mode === "confirm" ? (
      <>{t("Confirmá tu")}<br />
        <em>{t("correo")}</em>
      </>
    ) : mode === "forgot" || mode === "reset" ? (
      <>{t("Recuperá tu")}<br />
        <em>{t("cuenta")}</em>
      </>
    ) : (
      <>{t("Volvé a tu")}<br />
        <em>{t("comunidad")}</em>
      </>
    );
  const subtitle =
    mode === "signup"
      ? t("Creá tu cuenta y empezá tu pasaporte.")
      : mode === "confirm"
        ? t("Ingresá el código que enviamos a {email}.", { email })
        : mode === "forgot"
          ? t("Te enviaremos un código a tu correo.")
          : mode === "reset"
            ? t("Elegí una contraseña nueva.")
            : t("Ingresá para continuar tu pasaporte.");
  const needsPassword =
    mode === "login" || mode === "signup" || mode === "reset";
  const needsCode = mode === "confirm" || mode === "reset";
  const submitText =
    mode === "signup"
      ? t("Crear cuenta")
      : mode === "confirm"
        ? t("Confirmar correo")
        : mode === "forgot"
          ? t("Enviar código")
          : mode === "reset"
            ? t("Guardar contraseña")
            : t("Iniciar sesión");

  return (
    <main className="login-screen auth-screen">
      <button
        className="icon-button login-back"
        type="button"
        onClick={onBack}
        aria-label={t("Volver")}
      >
        <ArrowLeft size={22} />
      </button>
      {brand}
      <div className="login-hero">
        <span className="login-mark">
          ✦<br />
          ●●●
        </span>
        <h1>{heading}</h1>
        <p>{subtitle}</p>
      </div>
      <form onSubmit={submit}>
        {mode === "signup" && (
          <>
            <label htmlFor="auth-name">{t("Nombre y apellido")}</label>
            <div className="input-wrap">
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("Tu nombre")}
                required
                autoComplete="name"
                maxLength={100}
                disabled={busy}
              />
            </div>
          </>
        )}
        <label htmlFor="auth-email">{t("Correo electrónico")}</label>
        <div className="input-wrap">
          <Mail size={20} />
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t("tu@email.com")}
            required
            autoComplete="email"
            disabled={busy || mode === "confirm"}
          />
        </div>
        {needsCode && (
          <>
            <label htmlFor="auth-code">{t("Código de verificación")}</label>
            <div className="input-wrap">
              <input
                id="auth-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder={t("Código de 6 dígitos")}
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={busy}
              />
            </div>
          </>
        )}
        {needsPassword && (
          <>
            <label htmlFor="auth-password">
              {mode === "reset" ? t("Nueva contraseña") : t("Contraseña")}
            </label>
            <div className="input-wrap">
              <LockKeyhole size={20} />
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t("Tu contraseña")}
                required
                minLength={
                  mode === "signup" || mode === "reset" ? 12 : undefined
                }
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                disabled={busy}
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? t("Ocultar contraseña") : t("Mostrar contraseña")
                }
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </>
        )}
        {(mode === "signup" || mode === "reset") && (
          <p className="password-help">{t("Mínimo 12 caracteres, con mayúscula, minúscula, número y símbolo.")}</p>
        )}
        {mode === "login" && (
          <button
            className="auth-inline-link"
            type="button"
            onClick={() => {
              setPassword("");
              changeMode("forgot");
            }}
          >{t("Olvidé mi contraseña")}</button>
        )}
        {notice && (
          <p className="auth-notice" role="status">
            {t(notice)}
          </p>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {t(error)}
          </p>
        )}
        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? t("Un momento…") : submitText}
          <ChevronRight size={20} />
        </button>
      </form>
      {mode === "confirm" && (
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={async () => {
            try {
              await resendRegistrationCode(email);
              setNotice(t("Te enviamos otro código."));
              setError("");
            } catch (reason) {
              setError(authErrorMessage(reason));
            }
          }}
        >{t("Reenviar código")}</button>
      )}
      {mode === "login" ? (
        <p className="auth-switch">{t("¿Primera vez?")}{" "}
          <button type="button" onClick={() => changeMode("signup")}>{t("Crear cuenta")}</button>
        </p>
      ) : mode === "signup" || mode === "forgot" || mode === "reset" ? (
        <p className="auth-switch">{t("¿Ya tenés cuenta?")}{" "}
          <button type="button" onClick={() => changeMode("login")}>{t("Iniciar sesión")}</button>
        </p>
      ) : null}
    </main>
  );
}
