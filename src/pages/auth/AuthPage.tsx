import { FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { authClient } from "@/lib/auth-client";
import { Cpu, ShieldCheck } from "lucide-react";
import "./auth.css";

export default function AuthPage() {
  const { path = "sign-in" } = useParams();
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(search.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const verify = path === "verify-email" || needsVerification;
  const signup = path === "sign-up";

  useEffect(() => setEmail(search.get("email") ?? ""), [search]);
  useEffect(() => {
    if (location.state?.verified) setNotice("Email verified. Sign in with your credentials.");
  }, [location.state]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (verify) {
        const result = await authClient.emailOtp.verifyEmail({ email, otp });
        if (result.error) throw new Error(result.error.message);
        if (result.data && "session" in result.data && result.data.session) navigate("/");
        else navigate("/auth/sign-in", { state: { verified: true } });
        return;
      }
      if (signup) {
        const result = await authClient.signUp.email({ email, password, name });
        if (result.error) throw new Error(result.error.message);
        if (result.data?.user && !result.data.user.emailVerified) {
          navigate(`/auth/verify-email?email=${encodeURIComponent(email)}`);
          return;
        }
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          if (/verification|required|verify/i.test(result.error.message)) {
            setNeedsVerification(true);
            setError("Email verification is required. Enter the code from your email below.");
            return;
          }
          throw new Error(result.error.message);
        }
      }
      navigate("/");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Authentication failed.";
      if (/verification|required|verify/i.test(message)) {
        setNeedsVerification(true);
        setError("Email verification is required. Enter the code below or request another one.");
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    try {
      setError("");
      const result = await authClient.sendVerificationEmail({ email, callbackURL: `/auth/verify-email?email=${encodeURIComponent(email)}` });
      if (result.error) throw new Error(result.error.message);
      setNotice("Verification code sent. Check your inbox and spam folder.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resend code.");
    }
  }

  return <main className="auth-shell">
    <div className="auth-grid" />
    <section className="auth-card">
      <div className="auth-mark"><Cpu size={22} /><span>STARK INDUSTRIES <i>•</i> AI DIVISION</span></div>
      <div className="auth-reactor"><div /><div /><div /><Cpu size={33} /></div>
      <p className="auth-kicker">SECURE OPERATOR ACCESS <span> // 07.31</span></p>
      <h1>{verify ? "VERIFY IDENTITY" : signup ? "ENROL OPERATOR" : "WELCOME BACK"}</h1>
      <p className="auth-copy">{verify ? `Enter the six-digit code sent to ${email}.` : "Authorisation required to initialise the command interface."}</p>
      <form onSubmit={submit}>
        {signup && <label>OPERATOR NAME<input required value={name} onChange={event => setName(event.target.value)} autoComplete="name" /></label>}
        {!verify ? <>
          <label>EMAIL ADDRESS<input required type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label>
          <label>ACCESS KEY<input required minLength={8} type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={signup ? "new-password" : "current-password"} /></label>
        </> : <>
          <label>EMAIL ADDRESS<input required type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label>
          <label>VERIFICATION CODE<input required value={otp} onChange={event => setOtp(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} /></label>
        </>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        <button disabled={busy}>{busy ? "AUTHENTICATING…" : verify ? "VERIFY ACCESS" : signup ? "CREATE CREDENTIALS" : "INITIALISE SESSION"}<span>↗</span></button>
      </form>
      {verify ? <button className="auth-link-button" onClick={resend}>RESEND VERIFICATION CODE</button> : <p className="auth-switch">{signup ? "Already authorised?" : "New operator?"} <Link to={signup ? "/auth/sign-in" : "/auth/sign-up"}>{signup ? "Sign in" : "Create credentials"}</Link>{!signup && <> · <Link to={`/auth/verify-email?email=${encodeURIComponent(email)}`}>Enter verification code</Link></>}</p>}
      <footer><ShieldCheck size={13} /> ENCRYPTED CONNECTION <span>•</span> CREDENTIALS VERIFIED BY NEON AUTH</footer>
    </section>
    <aside className="auth-side">SYSTEM STATUS <b>ONLINE</b><br />AUTHENTICATION NODE <b>NE-07</b><br />ACCESS LEVEL <b>OPERATOR</b></aside>
  </main>;
}
