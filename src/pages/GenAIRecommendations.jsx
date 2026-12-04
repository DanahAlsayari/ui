import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { customerFields, initialCustomer } from "../data";
import { PageHeading } from "../components/Layout";

const METHODS = [
  {
    key: "Zero-shot",
    title: "Zero-Shot Prompting",
    description: "Generate recommendations using instructions and customer data, without examples.",
  },
  {
    key: "Few-shot",
    title: "Few-Shot Prompting",
    description: "Generate recommendations using instructions and two example reports.",
    recommended: true,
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
  const sections = parseExecutiveReport(result?.report);
  return (
    <section className="panel genai-report-card">
      <div className="panel-heading">
        <div>
          <span className="soft-tag">{method.key.toUpperCase()}</span>
          <h3>{method.title} report</h3>
        </div>
        {result && <span className="service-pill connected"><CheckCircle2 size={12} /> Generated</span>}
      </div>
      {result ? (
        <>
          <div className="report-meta">{result.provider} · {result.model}</div>
          <div className="report-sections">
            {sections.map((section, index) => (
              <section className={`report-section report-section-${index}`} key={section.title}>
                <div className="report-section-heading">
                  <span className="report-section-number">0{index + 1}</span>
                  <h4>{section.title}</h4>
                </div>
                {section.title === "Retention Recommendations" ? (
                  <ol className="report-action-list">
                    {section.items.map((item, itemIndex) => (
                      <li key={itemIndex}>
                        <span className="report-item-number">{itemIndex + 1}</span>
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
          <b>Your explanation will appear here</b>
          <p>Enter customer information, choose a prompting method, and generate the report.</p>
        </div>
      )}
    </section>
  );
}

export default function GenAIRecommendations({ apiUrl }) {
  const [customer, setCustomer] = useState(() => ({ ...initialCustomer }));
  const [method, setMethod] = useState("Few-shot");
  const [prediction, setPrediction] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function updateCustomer(fieldName, value) {
    setCustomer((current) => ({ ...current, [fieldName]: value }));
    setPrediction(null);
    setReport(null);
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

  async function handleGenerate(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setPrediction(null);
    setReport(null);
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

      const response = await fetch(`${apiUrl}/api/insights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            recency_days: payload.recency_days,
            loyalty_score: payload.loyalty_score,
            cart_abandonment_rate: payload.cart_abandonment_rate,
          },
          method,
          churn_prediction: predictionData.churn_prediction,
          churn_probability: predictionData.churn_probability,
        }),
      });
      const reportData = await response.json();
      if (!response.ok) throw new Error(reportData.detail || "Report generation failed");
      setReport(reportData);
    } catch (requestError) {
      setError(requestError.message || "Unable to generate the strategic explanation.");
    } finally {
      setLoading(false);
    }
  }

  const selectedMethod = METHODS.find((item) => item.key === method);
  const churnProbability = prediction ? Number(prediction.churn_probability) : 0;
  const isChurn = prediction?.churn_prediction === 1;

  return (
    <>
      <PageHeading
        title="GenAI strategic explanations"
        subtitle="Turn a customer churn prediction into a clear, actionable retention brief. The selected Gemini prompting method uses the live churn model output and customer information to explain the risk and recommend next steps."
      />

      <form className="panel customer-form genai-customer-form" onSubmit={handleGenerate}>
        <div className="panel-heading">
          <div>
            <h3>Customer information</h3>
            <p>Provide the customer features used by the churn prediction model.</p>
          </div>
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
                  {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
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
          <h3>Choose a prompting method</h3>
          <p>Which prompt would you like to use to generate the customer retention explanation?</p>
          <div className="genai-method-steps genai-method-options">
            {METHODS.map((item) => (
              <label className={`genai-method-option ${method === item.key ? "selected" : ""}`} key={item.key}>
                <input
                  type="radio"
                  name="prompting-method"
                  value={item.key}
                  checked={method === item.key}
                  onChange={() => { setMethod(item.key); setReport(null); setError(""); }}
                />
                <span className="genai-method-option-copy">
                  <b>{item.title}</b>
                  <span>{item.description}</span>
                </span>
                {item.recommended && <span className="genai-recommended">Recommended</span>}
              </label>
            ))}
          </div>
        </div>

        <button className="primary-button full-button" type="submit" disabled={loading}>
          <Sparkles size={15} />
          {loading ? "Generating strategic explanation…" : "Generate strategic explanation"}
        </button>
        {error && <div className="error-panel"><AlertTriangle size={16} /><span>{error}</span></div>}
      </form>

      {prediction && (
        <section className={`prediction-result ${isChurn ? "prediction-result-high" : "prediction-result-low"} genai-prediction-result`}>
          <div className="result-top">
            <div>
              <span className="field-label">CHURN PREDICTION</span>
              <h3>{prediction.churn_label}</h3>
              <p>{prediction.model}</p>
            </div>
            <div className="probability">
              <strong>{(churnProbability * 100).toFixed(1)}%</strong>
              <small>Churn probability</small>
            </div>
          </div>
          <div className="probability-track"><i style={{ width: `${churnProbability * 100}%` }} /></div>
        </section>
      )}

      <div className="genai-comparison-heading">
        <div>
          <span className="field-label">GENERATED OUTPUT</span>
          <h3>Strategic explanation</h3>
          <p>{selectedMethod.title}{selectedMethod.recommended ? " · Recommended method" : ""}</p>
        </div>
      </div>
      <ReportCard method={selectedMethod} result={report} />
    </>
  );
}
