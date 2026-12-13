import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Flag, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api-url";
import { useAuthSession } from "@/lib/auth-client";

type SecurityEvent = {
  id: string;
  event_type: string;
  severity: string;
  risk_level: string;
  user_id: string | null;
  email: string | null;
  ip_address: string | null;
  user_agent: string | null;
  resource: string | null;
  details: { httpStatus?: number } | null;
  created_at: string;
};

type SafetyReport = {
  id: string;
  reporter_user_id: string;
  reporter_email: string;
  category: string;
  description: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type AccessState = "checking" | "owner" | "denied" | "error";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function OwnerDashboard() {
  const { data, isPending } = useAuthSession();
  const user = data?.user;
  const [access, setAccess] = useState<AccessState>("checking");
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [reportFilter, setReportFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const statusResponse = await apiFetch("/api/admin/status");
      const status = await statusResponse.json().catch(() => ({ isOwner: false }));
      if (!statusResponse.ok || status?.isOwner !== true) {
        setAccess("denied");
        return;
      }
      const [eventsResponse, reportsResponse] = await Promise.all([
        apiFetch("/api/admin/security-events"),
        apiFetch("/api/admin/safety-reports"),
      ]);
      if (!eventsResponse.ok || !reportsResponse.ok) throw new Error("Security data could not be loaded.");
      setEvents(await eventsResponse.json());
      setReports(await reportsResponse.json());
      setAccess("owner");
    } catch {
      setAccess((previous) => (previous === "owner" ? previous : "error"));
      setError("The security console could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      setAccess("denied");
      return;
    }
    void load();
  }, [isPending, user, load]);

  const filteredEvents = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return events.filter((event) => {
      if (severityFilter !== "all" && event.risk_level !== severityFilter && event.severity !== severityFilter) return false;
      if (!needle) return true;
      return [event.event_type, event.email, event.ip_address, event.resource].some((value) =>
        value?.toLowerCase().includes(needle),
      );
    });
  }, [events, severityFilter, query]);

  const filteredReports = reportFilter === "all" ? reports : reports.filter((report) => report.status === reportFilter);
  const warningCount = events.filter((event) => event.severity !== "info" || event.risk_level === "high").length;
  const highRiskCount = events.filter((event) => event.risk_level === "high").length;
  const openReports = reports.filter((report) => report.status === "open").length;

  async function updateReportStatus(report: SafetyReport, status: string) {
    setUpdatingId(report.id);
    setNotice("");
    try {
      const response = await apiFetch(`/api/admin/safety-reports/${report.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const updated = await response.json().catch(() => null);
      if (!response.ok || !updated) throw new Error("Status could not be updated.");
      setReports((rows) => rows.map((row) => (row.id === report.id ? updated : row)));
      setNotice("Report status updated.");
    } catch {
      setNotice("That status change failed. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  }

  if (isPending || access === "checking") {
    return (
      <main className="owner-shell">
        <div className="owner-state" role="status">
          <ShieldCheck size={28} />
          <h1>Verifying owner access…</h1>
          <p>The server checks your signed-in, verified email before any security data is released.</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="owner-shell">
        <div className="owner-state">
          <ShieldAlert size={28} />
          <h1>Sign-in required</h1>
          <p>This console is visible only to the verified owner account.</p>
          <Link className="owner-button" to="/auth/sign-in">OPERATOR SIGN IN</Link>
        </div>
      </main>
    );
  }

  if (access === "denied") {
    return (
      <main className="owner-shell">
        <div className="owner-state">
          <ShieldAlert size={28} />
          <h1>Owner access required</h1>
          <p>
            Your account ({user.email}) is not the verified owner account configured on the server, so no security
            events or safety reports are shown. Access is enforced by the server — hiding this page is not the
            protection.
          </p>
          <Link className="owner-button" to="/">RETURN TO J.A.R.V.I.S.</Link>
        </div>
      </main>
    );
  }

  if (access === "error") {
    return (
      <main className="owner-shell">
        <div className="owner-state">
          <ShieldAlert size={28} />
          <h1>Console unavailable</h1>
          <p>{error || "Something went wrong while loading security data."}</p>
          <button className="owner-button" onClick={() => void load()}>TRY AGAIN</button>
        </div>
      </main>
    );
  }

  return (
    <main className="owner-shell">
      <header className="owner-header">
        <div>
          <Link className="owner-back" to="/"><ArrowLeft size={14} /> J.A.R.V.I.S.</Link>
          <p className="owner-kicker">LEGALLY DISTINGUISHED INDUSTRIES // OWNER ONLY</p>
          <h1>Security Console</h1>
          <p className="owner-sub">
            Signed in as {user.email}. Events and reports are retained for 90 days. Passwords, tokens, and message
            contents are never stored here.
          </p>
        </div>
        <button className="owner-refresh" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={15} className={loading ? "spinning" : ""} /> {loading ? "REFRESHING…" : "REFRESH"}
        </button>
      </header>

      {error && <p className="owner-alert" role="alert">{error}</p>}
      {notice && <p className="owner-notice" role="status">{notice}</p>}

      <section className="owner-stat-grid" aria-label="Security summary">
        <div className="owner-stat"><span>EVENTS · 90 DAYS</span><b>{events.length}</b></div>
        <div className="owner-stat"><span>WARNINGS &amp; HIGH</span><b>{warningCount}</b></div>
        <div className="owner-stat danger"><span>REPEATED-FAILURE RISK</span><b>{highRiskCount}</b></div>
        <div className="owner-stat"><span>OPEN SAFETY REPORTS</span><b>{openReports}</b></div>
      </section>

      <section className="owner-panel">
        <div className="owner-panel-head">
          <h2><ShieldAlert size={17} /> Security events</h2>
          <div className="owner-filters">
            <label>
              SEVERITY
              <select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)}>
                <option value="all">All</option>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="high">High</option>
              </select>
            </label>
            <label>
              SEARCH
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Email, IP, event, resource…" />
            </label>
          </div>
        </div>
        {filteredEvents.length === 0 ? (
          <p className="owner-empty">No security events match. Failed sign-ins, unauthorized API attempts, and safety-report submissions will appear here.</p>
        ) : (
          <div className="owner-table-wrap">
            <table className="owner-table">
              <thead>
                <tr><th>Time</th><th>Event</th><th>Risk</th><th>Account</th><th>IP</th><th>Resource</th><th>Detail</th></tr>
              </thead>
              <tbody>
                {filteredEvents.map((event) => (
                  <tr key={event.id}>
                    <td data-label="Time">{formatTime(event.created_at)}</td>
                    <td data-label="Event"><b>{event.event_type}</b>{event.user_agent && <small title={event.user_agent}>{event.user_agent}</small>}</td>
                    <td data-label="Risk">
                      <span className={`severity-badge severity-${event.risk_level}`}>{event.risk_level}</span>
                      {event.risk_level === "high" && <small className="risk-note">5+ failures / 15 min</small>}
                    </td>
                    <td data-label="Account">{event.email || event.user_id || "—"}</td>
                    <td data-label="IP">{event.ip_address || "—"}</td>
                    <td data-label="Resource">{event.resource || "—"}</td>
                    <td data-label="Detail">{event.details?.httpStatus ? `HTTP ${event.details.httpStatus}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="owner-panel">
        <div className="owner-panel-head">
          <h2><Flag size={17} /> Safety reports</h2>
          <div className="owner-filters">
            <label>
              STATUS
              <select value={reportFilter} onChange={(event) => setReportFilter(event.target.value)}>
                <option value="all">All</option>
                <option value="open">Open</option>
                <option value="reviewing">Reviewing</option>
                <option value="resolved">Resolved</option>
              </select>
            </label>
          </div>
        </div>
        {filteredReports.length === 0 ? (
          <p className="owner-empty">No safety reports match this filter. Users can submit one from Settings in the main app.</p>
        ) : (
          <div className="owner-report-list">
            {filteredReports.map((report) => (
              <article className="owner-report-card" key={report.id}>
                <header>
                  <span className="report-category">{report.category}</span>
                  <span className={`report-status status-${report.status}`}>{report.status}</span>
                </header>
                <p>{report.description}</p>
                <footer>
                  <span>{report.reporter_email}</span>
                  <span>Filed {formatTime(report.created_at)}</span>
                  <label>
                    STATUS
                    <select
                      value={report.status}
                      disabled={updatingId === report.id}
                      onChange={(event) => void updateReportStatus(report, event.target.value)}
                    >
                      <option value="open">Open</option>
                      <option value="reviewing">Reviewing</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </label>
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
