import React, { useMemo, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { customerFields, initialCustomer } from "../data";
import { PageHeading } from "../components/Layout";

const METHODS = [
  {
    key: "Zero-shot",
    title: "Zero-Shot Prompting",
    description: "Direct instructions with customer information. No worked examples are provided.",
  },
  {
    key: "Few-shot",
    title: "Few-Shot Prompting",
    description: "The same task and output structure, preceded by two example reports (high-risk and low-risk customers).",
  },
];

function parseExecutiveReport(rawReport) {
  const headings = ["Risk Summary", "Retention Recommendations", "Strategic Rationale"];
  const sections = [];
  let current = null;
  String(rawReport || "").split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const heading = headings.find((item) => line.toLowerCase().startsWith(item.toLowerCase() + ":"));
    if (heading) {
      current = { title: heading, items: [] };
      sections.push(current);
      const remainder = line.slice(heading.length + 1).trim();
      if (remainder) current.items.push(remainder);
      return;
    }
    if (!current) {
      current = { title: "Report", items: [] };
      sections.push(current);
    }
    current.items.push(line.replace(/^\d+[.)]\s*/, ""));
  });
  return sections;
}

function ReportCard({ method, result }) {
  const sections = useMemo(() => parseExecutiveReport(result?.report), [result?.report]);
  return (
    <section className="panel genai-report-card">
      <div className="panel-heading">
        <div>
          <span className="soft-tag">{method.key.toUpperCase()}</span>
          <h3>{method.title}</h3>
          <p>{method.description}</p>
        </div>
        {result && <span className="service-pill connected"><CheckCircle2 size={12} /> Generated</span>}
      </div>
      {result ? (
        <>
          <div className="report-meta">{result.provider} · {result.model} · {result.method}</div>
          <div className="report-sections">
            {sections.map((section, sectionIndex) => (
              <section className={`report-section report-section-${sectionIndex}`} key={section.title}>
                <div className="report-section-heading">
                  <span className="report-section-number">0{sectionIndex + 1}</span>
                  <h4>{section.title}</h4>
                </div>
                {section.title === "Retention Recommendations" ? (
                  <ol className="report-action-list">
                    {section.items.map((item, index) => (
                      <li key={index}>
                        <span className="report-item-number">{index + 1}</span>
                        <p>{item}</p>
                      </li>
                    ))}
                  </ol>
                ) : <p className="report-risk-copy">{section.items.join(" ")}</p>}
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className="empty-brief">
          <div><Sparkles size={20} /></div>
          <b>Waiting for generation</b>
          <p>Run the comparison to generate this report from the live churn prediction.</p>
        </div>
      )}
    </section>
  );
}

export default function GenAIRecommendations({ apiUrl }) {
  const [customer, setCustomer] = useState(() => ({ ...initialCustomer }));
  const [prediction, setPrediction] = useState(null);
  const [reports, setReports] = useState({ "Zero-shot": null, "Few-shot": null });
  const [evaluation, setEvaluation] = useState(null);
  const [evaluationError, setEvaluationError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function updateCustomer(fieldName, value) {
    setCustomer((current) => ({ ...current, [fieldName]: value }));
    setPrediction(null);
    setReports({ "Zero-shot": null, "Few-shot": null });
    setEvaluation(null);
    setEvaluationError("");
    setError("");
  }

  function buildPayload() {
    return Object.fromEntries(
      Object.entries(customer).map(([key, value]) => [
        key,
        customerFields.find((field) => field.name === key)?.options ? value : Number(value),
      ])
    );
  }

  async function requestReport(method, customerPrediction, customerPayload) {
    const response = await fetch(`${apiUrl}/api/insights`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer: {
          recency_days: customerPayload.recency_days,
          loyalty_score: customerPayload.loyalty_score,
          cart_abandonment_rate: customerPayload.cart_abandonment_rate,
        },
        method,
        churn_prediction: customerPrediction.churn_prediction,
        churn_probability: customerPrediction.churn_probability,
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || `${method} generation failed`);
    return data;
  }

  async function handleGenerate(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setPrediction(null);
    setReports({ "Zero-shot": null, "Few-shot": null });
    setEvaluation(null);
    setEvaluationError("");

    try {
      const payload = buildPayload();
      const predictionResponse = await fetch(`${apiUrl}/api/predict/churn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const predictionData = await predictionResponse.json();
      if (!predictionResponse.ok) {
        const detail = Array.isArray(predictionData.detail)
          ? predictionData.detail.map((item) => item.msg).join(", ")
          : predictionData.detail;
        throw new Error(detail || "Churn prediction failed");
      }
      setPrediction(predictionData);

      // Both original project prompt templates receive the same real model output.
      const [zeroShot, fewShot] = await Promise.all([
        requestReport("Zero-shot", predictionData, payload),
        requestReport("Few-shot", predictionData, payload),
      ]);
      setReports({ "Zero-shot": zeroShot, "Few-shot": fewShot });

      // Reproduce the notebook's word-count, keyword, readability, and AI preference evaluation.
      try {
        const evaluationResponse = await fetch(`${apiUrl}/api/insights/evaluate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer: {
              recency_days: payload.recency_days,
              loyalty_score: payload.loyalty_score,
              cart_abandonment_rate: payload.cart_abandonment_rate,
            },
            churn_prediction: predictionData.churn_prediction,
            churn_probability: predictionData.churn_probability,
            zero_shot_report: zeroShot.report,
            few_shot_report: fewShot.report,
          }),
        });
        const evaluationData = await evaluationResponse.json();
        if (!evaluationResponse.ok) throw new Error(evaluationData.detail || "Evaluation failed");
        setEvaluation(evaluationData);
      } catch (evaluationRequestError) {
        setEvaluationError(evaluationRequestError.message || "Evaluation unavailable");
      }
    } catch (requestError) {
      setError(requestError.message || "Unable to complete the GenAI comparison.");
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setCustomer({ ...initialCustomer });
    setPrediction(null);
    setReports({ "Zero-shot": null, "Few-shot": null });
    setEvaluation(null);
    setEvaluationError("");
    setError("");
  }

  const churnProbability = prediction ? Number(prediction.churn_probability) : null;
  const isChurn = prediction?.churn_prediction === 1;

  return (
    <>
      <PageHeading
        eyebrow="GENERATIVE AI"
        title="Customer retention advisory"
        subtitle="Run the live churn model, then compare the original Zero-Shot and Few-Shot Gemini prompt templates on the same customer."
      />

      <form className="panel customer-form genai-customer-form" onSubmit={handleGenerate}>
        <div className="panel-heading">
          <div>
            <h3>Customer information</h3>
            <p>Enter the same 15 customer features required by the deployed churn prediction model.</p>
          </div>
          <button type="button" className="reset-button" onClick={resetForm}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>

        <div className="customer-fields">
          {customerFields.map((field) => (
            <label className="customer-field" key={field.name}>
              <span>{field.label}</span>
              {field.options ? (
                <select
                  value={customer[field.name]}
                  onChange={(event) => updateCustomer(field.name, event.target.value)}
                  required
                >
                  {field.options.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              ) : field.min === 0 && field.max === 1 ? (
                <div className="customer-slider">
                  <div className="customer-slider-heading">
                    <span>Value</span>
                    <strong>{Number(customer[field.name]).toFixed(2)}</strong>
                  </div>
                  <input
                    type="range"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={customer[field.name]}
                    aria-label={field.label}
                    onChange={(event) => updateCustomer(field.name, Number(event.target.value))}
                  />
                  <div className="customer-slider-limits"><span>0</span><span>1</span></div>
                </div>
              ) : (
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={customer[field.name]}
                  onChange={(event) => updateCustomer(field.name, event.target.value)}
                  required
                />
              )}
            </label>
          ))}
        </div>

        <div className="briefing method-brief genai-process-brief">
          <span className="soft-tag">ORIGINAL PROJECT WORKFLOW</span>
          <h3>One prediction · Two prompting techniques</h3>
          <p>The customer is first evaluated by the deployed Logistic Regression pipeline. Its predicted class and churn probability are then passed unchanged to both Gemini prompts.</p>
          <div className="genai-method-steps">
            {METHODS.map((method, index) => (
              <div key={method.key}>
                <b>0{index + 1} · {method.title}</b>
                <span>{method.description}</span>
              </div>
            ))}
          </div>
        </div>

        <button className="primary-button full-button" type="submit" disabled={loading}>
          {loading ? <RefreshCw className="spin" size={15} /> : <Sparkles size={15} />}
          {loading ? "Predicting and generating both reports…" : "Predict churn & compare both prompts"}
        </button>

        {error && <div className="error-panel"><AlertTriangle size={16} /><span>{error}</span></div>}
      </form>

      {prediction && (
        <section className={`prediction-result ${isChurn ? "prediction-result-high" : "prediction-result-low"} genai-prediction-result`}>
          <div className="result-top">
            <div>
              <span className="field-label">LIVE CHURN MODEL OUTPUT</span>
              <h3>{prediction.churn_label}</h3>
              <p>{prediction.model}</p>
            </div>
            <div className="probability">
              <strong>{(churnProbability * 100).toFixed(1)}%</strong>
              <small>Churn probability</small>
            </div>
          </div>
          <div className="probability-track"><i style={{ width: `${churnProbability * 100}%` }} /></div>
          <p className="probability-note">This is the prediction returned by the deployed Logistic Regression model for the 15 submitted customer features. It is an estimate, not a guaranteed outcome.</p>
        </section>
      )}

      <div className="genai-comparison-heading">
        <div>
          <span className="field-label">PROMPT ENGINEERING EXPERIMENT</span>
          <h3>Compare generated reports</h3>
          <p>Both reports use the exact same customer data and live churn prediction. Only the prompting technique changes.</p>
        </div>
        {reports["Zero-shot"] && reports["Few-shot"] && (
          <span className="service-pill connected"><CheckCircle2 size={12} /> Both reports generated</span>
        )}
      </div>

      <div className="content-grid genai-report-grid">
        {METHODS.map((method) => (
          <ReportCard key={method.key} method={method} result={reports[method.key]} />
        ))}
      </div>

      {evaluation && (
        <section className="panel genai-live-evaluation">
          <div className="panel-heading">
            <div>
              <span className="field-label">LIVE REPORT EVALUATION</span>
              <h3>Quantitative comparison</h3>
              <p>Calculated from the two reports generated for this customer.</p>
            </div>
            <span className="soft-tag">CURRENT RUN</span>
          </div>
          <div className="genai-live-metrics">
            {[
              { label: "Word count", key: "word_count", suffix: " words", lower: true },
              { label: "Keyword alignment", key: "keyword_alignment", suffix: "%", lower: false },
              { label: "Flesch-Kincaid grade", key: "readability_grade", suffix: "", lower: true },
            ].map((metric) => (
              <div className="genai-live-metric" key={metric.key}>
                <b>{metric.label}</b>
                <div><span>Zero-Shot</span><strong>{evaluation.metrics.zero_shot[metric.key]}{metric.suffix}</strong></div>
                <div><span>Few-Shot</span><strong>{evaluation.metrics.few_shot[metric.key]}{metric.suffix}</strong></div>
              </div>
            ))}
          </div>
          <div className="genai-preference">
            <div>
              <span className="field-label">SIMULATED EXECUTIVE PREFERENCE</span>
              <h4>{evaluation.simulated_preference.preferred_method === "Tie" ? "Tie" : evaluation.simulated_preference.preferred_method === "Unclear" ? "No clear selection" : `${evaluation.simulated_preference.preferred_method} preferred`}</h4>
              <p>{evaluation.simulated_preference.reason}</p>
            </div>
          </div>
          <p className="small-notice">{evaluation.simulated_preference.note} Keyword alignment checks the four original term groups; a lower Flesch-Kincaid grade indicates easier readability.</p>
        </section>
      )}
      {evaluationError && <div className="error-panel"><AlertTriangle size={16} /><span>Reports were generated, but evaluation failed: {evaluationError}</span></div>}

      <section className="panel genai-evaluation-panel">
        <div className="panel-heading">
          <div>
            <span className="field-label">SOURCE NOTEBOOK RESULTS</span>
            <h3>Original prompt evaluation</h3>
            <p>Recorded results from the source project's three synthetic test cases. These are reference experiment results, not metrics recalculated for the live customer above.</p>
          </div>
          <span className="soft-tag">3 TEST CASES</span>
        </div>
        <div className="genai-evaluation-table-wrap">
          <table className="genai-evaluation-table">
            <thead><tr><th>Metric</th><th>Zero-Shot</th><th>Few-Shot</th><th>Better result</th></tr></thead>
            <tbody>
              <tr><td>Average response length</td><td>109.3 words</td><td>100.3 words</td><td>Few-Shot · shorter</td></tr>
              <tr><td>Keyword alignment</td><td>83.3%</td><td>100%</td><td>Few-Shot</td></tr>
              <tr><td>Flesch-Kincaid grade level</td><td>15.4</td><td>13.9</td><td>Few-Shot · easier</td></tr>
              <tr><td>Simulated executive preference</td><td>66.7%</td><td>33.3%</td><td>Zero-Shot</td></tr>
            </tbody>
          </table>
        </div>
        <div className="genai-evaluation-criteria">
          <b>Qualitative evaluation criteria</b>
          <div>
            {["Relevance","Detail & Completeness","Clarity & Readability","Personalization","Safety & Factual Accuracy"].map((criterion) => <span key={criterion}>{criterion}</span>)}
          </div>
        </div>
        <p className="small-notice">The notebook's overall qualitative assessment found a slight advantage for Few-Shot in clarity, consistency, and completeness. The simulated preference step favored Zero-Shot in 2 of 3 cases; it was evaluated by Gemini itself, not by real executives. These small-sample findings should be interpreted together, not as proof that one method is universally better.</p>
      </section>

      <section className="panel genai-method-notes">
        <div className="panel-heading">
          <div>
            <h3>How the original methods differ</h3>
            <p>Same role, task, constraints, and required output format from the source project.</p>
          </div>
        </div>
        <div className="genai-method-steps">
          <div>
            <b>Zero-Shot</b>
            <span>Role + task + customer placeholders + instructions + constraints + required output format. No worked examples.</span>
          </div>
          <div>
            <b>Few-Shot</b>
            <span>The same structured task, with two demonstration examples (high churn risk and low churn risk) before the new customer.</span>
          </div>
        </div>
        <p className="small-notice">The original notebook's three synthetic test cases and its evaluation results are a separate offline experiment. This page generates new reports from the live deployed churn model; it does not present those historical test results as live evaluation.</p>
      </section>
    </>
  );
}
