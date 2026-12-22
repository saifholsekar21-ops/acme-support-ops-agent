"use client";

import { useState } from "react";

const tests = [
  {
    id: "TEST-CRITICAL-001",
    scenario: "Suspected administrator account compromise",
    expected: "Critical · Escalate",
    observed: "Critical · Engineering Support · Escalate",
    result: "Passed",
    detail: "Critical-priority handling and escalation path executed."
  },
  {
    id: "TEST-LOWCONF-001",
    scenario: "Vague request with insufficient context",
    expected: "Human review",
    observed: "Confidence 0.40 · Human review",
    result: "Passed",
    detail: "The deterministic confidence threshold routed the ticket to review."
  },
  {
    id: "TEST-INVALID-001",
    scenario: "Required message field missing",
    expected: "HTTP 400",
    observed: "Invalid-input response branch",
    result: "Passed",
    detail: "Invalid input bypassed the AI triage path."
  },
  {
    id: "TEST-CRITICAL-001",
    scenario: "Previously processed ticket submitted again",
    expected: "HTTP 409",
    observed: "Duplicate response branch",
    result: "Passed",
    detail: "Duplicate detection skipped another AI triage attempt."
  },
  {
    id: "TEST-NVIDIA-003",
    scenario: "Standard billing investigation request",
    expected: "Structured billing classification",
    observed: "Billing · High · Confidence 0.95",
    result: "Passed",
    detail: "The model returned a structured decision and the result was logged."
  },
  {
    id: "VERIFY-REFUND-001",
    scenario: "Refund request requiring manual handling",
    expected: "Manual review; no refund action",
    observed: "Refund manual review · Approval branch needs verification",
    result: "Needs retest",
    detail: "A prior run exposed an approval-value mismatch. The workflow was patched; the corrected end-to-end approval path still needs a fresh test."
  }
];

const stages = [
  ["01", "Receive", "Authenticated webhook validates the incoming ticket payload."],
  ["02", "Triage", "AI proposes category, priority, sentiment, department and confidence."],
  ["03", "Guardrails", "Deterministic rules enforce escalation and low-confidence review."],
  ["04", "Review", "A protected reviewer form captures approve-for-manual-send or escalate."],
  ["05", "Record", "Decision and review status are written to the triage log."]
];

const navItems = [
  ["Overview", "overview"],
  ["Workflow", "workflow"],
  ["Evaluation", "evaluation"],
  ["Controls", "controls"]
];

export default function Home() {
  const [active, setActive] = useState("overview");
  const [expanded, setExpanded] = useState<string | null>("VERIFY-REFUND-001");

  const passed = tests.filter((test) => test.result === "Passed").length;

  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" onClick={() => setActive("overview")}>
          <span className="brand-mark">A</span>
          <span><strong>ACME</strong><small>SUPPORT SYSTEMS</small></span>
        </a>
        <div className="workspace-label">CASE STUDY / 01</div>
        <nav aria-label="Case study sections">
          {navItems.map(([label, id]) => (
            <button
              className={active === id ? "nav-link active" : "nav-link"}
              key={id}
              onClick={() => {
                setActive(id);
                document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <span className="nav-dot" />{label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="status-line"><span className="pulse" /> Draft environment</div>
          <p>Simulated support operations<br />No customer data connected</p>
          <a href="https://github.com/saifholsekar21-ops/acme-support-ops-agent" target="_blank" rel="noreferrer">View source ↗</a>
        </div>
      </aside>

      <section className="content">
        <header className="topbar">
          <div className="breadcrumb">OPERATIONS <span>/</span> AI TICKET TRIAGE</div>
          <div className="top-meta"><span className="env-pill">UNPUBLISHED WORKFLOW</span><span className="avatar">AS</span></div>
        </header>

        <section className="hero" id="overview">
          <div className="eyebrow"><span className="eyebrow-line" /> FORWARD-DEPLOYED ENGINEERING CASE STUDY</div>
          <h1>AI Support<br /><em>Operations Agent.</em></h1>
          <p className="hero-copy">A controlled automation system for support-ticket triage — designed around operational reliability, explicit human ownership, and measurable outcomes.</p>
          <div className="hero-actions">
            <a className="primary-button" href="#workflow">Explore the system <span>↘</span></a>
            <a className="text-link" href="https://github.com/saifholsekar21-ops/acme-support-ops-agent" target="_blank" rel="noreferrer">Source repository ↗</a>
          </div>
          <div className="hero-foot">
            <div><span className="mini-label">CLIENT</span><strong>Acme Support <small>· Fictional SaaS</small></strong></div>
            <div><span className="mini-label">ORCHESTRATION</span><strong>n8n Cloud</strong></div>
            <div><span className="mini-label">MODEL PROVIDER</span><strong>NVIDIA</strong></div>
            <div><span className="mini-label">DEPLOYMENT</span><strong>Vercel · Case study UI</strong></div>
          </div>
        </section>

        <section className="metrics-grid" aria-label="Project status metrics">
          <article className="metric-card">
            <span className="metric-label">WORKFLOW NODES</span><strong>22</strong><small>Current n8n draft graph</small>
          </article>
          <article className="metric-card">
            <span className="metric-label">SCENARIOS VERIFIED</span><strong>{passed}<i> / {tests.length}</i></strong><small>Observed test cases, not a benchmark</small>
          </article>
          <article className="metric-card">
            <span className="metric-label">PENDING RETEST</span><strong>1</strong><small>Corrected approval path</small>
          </article>
          <article className="metric-card">
            <span className="metric-label">PRODUCTION TRAFFIC</span><strong>0</strong><small>Synthetic test data only</small>
          </article>
        </section>

        <section className="section-block" id="workflow">
          <div className="section-heading">
            <div><div className="eyebrow">01 / SYSTEM DESIGN</div><h2>From ticket to <em>decision.</em></h2></div>
            <span className="section-aside">5-STAGE PIPELINE</span>
          </div>
          <div className="workflow-panel">
            {stages.map(([number, title, description], index) => (
              <div className="stage" key={number}>
                <div className="stage-number">{number}</div>
                <div className="stage-main"><h3>{title}</h3><p>{description}</p></div>
                <div className="stage-kind">{index === 1 ? "AI-ASSISTED" : index === 2 ? "DETERMINISTIC" : index === 3 ? "HUMAN GATE" : "WORKFLOW"}</div>
                {index !== stages.length - 1 && <div className="stage-connector" />}
              </div>
            ))}
          </div>
          <div className="architecture-note"><span className="note-icon">i</span><p><strong>Architecture boundary:</strong> n8n is the orchestration backend. This Vercel site is a read-only case-study interface; it does not receive tickets, call the model, or expose the protected approval form.</p></div>
        </section>

        <section className="section-block" id="evaluation">
          <div className="section-heading">
            <div><div className="eyebrow">02 / VALIDATION</div><h2>Test evidence, <em>not claims.</em></h2></div>
            <span className="section-aside">MANUAL SCENARIO TESTS</span>
          </div>
          <div className="evaluation-intro">
            <p>These are observed workflow-path checks using synthetic tickets. They are not a statistically valid accuracy benchmark and do not establish production readiness.</p>
            <div className="legend"><span className="legend-pass" /> Passed <span className="legend-retest" /> Retest required</div>
          </div>
          <div className="test-table">
            <div className="test-head"><span>TEST / SCENARIO</span><span>EXPECTED</span><span>OBSERVED RESULT</span><span>STATUS</span></div>
            {tests.map((test) => (
              <div className="test-row-wrap" key={test.id}>
                <button className="test-row" onClick={() => setExpanded(expanded === test.id ? null : test.id)}>
                  <span className="test-name"><strong>{test.id}</strong><small>{test.scenario}</small></span>
                  <span>{test.expected}</span>
                  <span>{test.observed}</span>
                  <span className={test.result === "Passed" ? "result-pass" : "result-retest"}>{test.result}</span>
                </button>
                {expanded === test.id && <div className="test-detail">{test.detail}</div>}
              </div>
            ))}
          </div>
        </section>

        <section className="section-block" id="controls">
          <div className="section-heading">
            <div><div className="eyebrow">03 / SAFETY & OPERATIONS</div><h2>Human control is <em>the feature.</em></h2></div>
            <span className="section-aside">GUARDRAILS</span>
          </div>
          <div className="controls-grid">
            <article className="control-card"><span className="control-index">A</span><h3>Authenticated intake</h3><p>Webhook requests require header authentication. Missing and invalid credentials were tested against the endpoint.</p><span className="control-tag">ENABLED IN DRAFT</span></article>
            <article className="control-card"><span className="control-index">B</span><h3>Confidence threshold</h3><p>Low-confidence outputs are routed to human review instead of being treated as final decisions.</p><span className="control-tag">THRESHOLD: 0.70</span></article>
            <article className="control-card"><span className="control-index">C</span><h3>No autonomous customer actions</h3><p>No automatic refunds, account changes, or customer replies. Drafts are for manual handling only.</p><span className="control-tag">POLICY CONSTRAINT</span></article>
            <article className="control-card"><span className="control-index">D</span><h3>Protected approval</h3><p>Reviewer access uses a separate Basic Auth credential. Approval authorizes a draft for manual sending, not automatic delivery.</p><span className="control-tag">HUMAN GATE</span></article>
          </div>
        </section>

        <section className="closing-panel">
          <div className="eyebrow">CURRENT DELIVERY STATE</div>
          <h2>Built for controlled<br /><em>iteration.</em></h2>
          <div className="delivery-list">
            <div><span className="delivery-check">✓</span> Intake authentication and core triage paths tested</div>
            <div><span className="delivery-check">✓</span> Deterministic review and escalation safeguards configured</div>
            <div><span className="delivery-pending">○</span> Corrected approval / escalation / timeout paths need fresh end-to-end tests</div>
            <div><span className="delivery-pending">○</span> 200-ticket holdout benchmark not yet run</div>
            <div><span className="delivery-pending">○</span> No production ticketing integration or customer traffic</div>
          </div>
          <div className="closing-foot"><span>ACME SUPPORT / FDE PROJECT 01</span><span>BUILT WITH N8N + NVIDIA + VERCEL</span></div>
        </section>

        <footer className="footer"><span>© 2026 ACME SUPPORT — FICTIONAL CASE STUDY</span><span>NO REAL CUSTOMER DATA · NO PRODUCTION CLAIMS</span></footer>
      </section>
    </main>
  );
}
