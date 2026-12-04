import React, { useState } from "react";
import { Activity, AlertTriangle, Sparkles } from "lucide-react";
import { customerFields, initialCustomer, modelResults } from "../data";
import { PageHeading } from "../components/Layout";
import ChurnPredictionResult from "../components/ChurnPredictionResult";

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

function ReportCard({ method, result, loading }) {
  const sections = parseExecutiveReport(result?.report);
  return (
    <section className="panel genai-report-card">
      <div className="panel-heading">
        <div>
          <h3>{method.title} report</h3>
        </div>
      </div>
      {loading ? (
        <div className="empty-brief genai-loading-state" role="status" aria-live="polite">
          <div className="genai-loading-spinner" />
          <b>Analyzing customer data...</b>
          <p>Generating your strategic explanation. This may take a few moments.</p>
        </div>
      ) : result ? (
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

      // Run both segmentation models for the same customer before requesting GenAI.
      const [kmeansResponse, gmmResponse] = await Promise.all([
        fetch(`${apiUrl}/api/predict/cluster`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
        fetch(`${apiUrl}/api/predict/cluster/gmm`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      ]);

      const [kmeansData, gmmData] = await Promise.all([
        kmeansResponse.json(),
        gmmResponse.json(),
      ]);

      const getApiError = (data, fallback) => {
        const detail = data?.detail;
        if (Array.isArray(detail)) return detail.map((item) => item.msg).join(", ");
        return typeof detail === "string" ? detail : fallback;
      };
      if (!kmeansResponse.ok) {
        throw new Error(`K-Means segmentation failed: ${getApiError(kmeansData, "Unable to classify this customer.")}`);
      }
      if (!gmmResponse.ok) {
        throw new Error(`GMM segmentation failed: ${getApiError(gmmData, "Unable to classify this customer.")}`);
      }

      const response = await fetch(`${apiUrl}/api/insights`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: payload,
          method,
          churn_prediction: predictionData.churn_prediction,
          churn_probability: predictionData.churn_probability,
          kmeans_persona: kmeansData.cluster_name,
          gmm_persona: gmmData.cluster_name,
          gmm_confidence: gmmData.confidence,
        }),
      });
      const reportData = await response.json();
      if (!response.ok) throw new Error(getApiError(reportData, "Report generation failed"));
      setReport(reportData);
    } catch (requestError) {
      setError(requestError.message || "Unable to generate the strategic explanation.");
    } finally {
      setLoading(false);
    }
  }

  const selectedMethod = METHODS.find((item) => item.key === method);
  const churnProbability = prediction
    ? Math.min(1, Math.max(0, Number(prediction.churn_probability) || 0))
    : 0;
  const predictionConfidence = Math.max(churnProbability, 1 - churnProbability);
  const isChurn = Number(prediction?.churn_prediction) === 1;

  return (
    <>
      <PageHeading
        title="Churn Prediction & GenAI Explanation"
        subtitle="Predict customer churn, understand the risk, and generate actionable retention strategies with AI."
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
          
          <h3>Choose a prompting method</h3>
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
          {loading ? "Generating churn prediction & explanation…" : "Generate churn prediction & explanation"}
        </button>
        {error && <div className="error-panel"><AlertTriangle size={16} /><span>{error}</span></div>}
      </form>

      <ChurnPredictionResult result={prediction} />

      <div style={{ marginTop: "36px" }}>
        <ReportCard method={selectedMethod} result={report} loading={loading} />
      </div>

      <section className="panel mt-panel">
        <div className="panel-heading">
          <div>
            <h3>Model Evaluation Metrics</h3>
            <p>Test-set performance of the selected Logistic Regression baseline. These metrics describe overall model performance.</p>
          </div>
          <span className="soft-tag">SELECTED MODEL</span>
        </div>
        <div className="model-summary">
          <div className="model-summary-icon"><Activity size={19} /></div>
          <div>
            <b>Logistic Regression · Baseline</b>
            <p>Selected to estimate customer churn using the 15 customer features, with One-Hot Encoding for categorical data and StandardScaler for numerical data.</p>
          </div>
        </div>
        <div className="model-metrics-grid">
          {[
            { label: "Accuracy", value: modelResults[0].accuracy, detail: "Overall correct predictions" },
            { label: "Precision", value: modelResults[0].precision, detail: "Correct positive predictions" },
            { label: "Recall", value: modelResults[0].recall, detail: "Churn cases correctly identified" },
            { label: "F1-score", value: modelResults[0].f1, detail: "Balance of precision and recall" },
            { label: "ROC-AUC", value: modelResults[0].auc, detail: "Ability to distinguish the classes" },
          ].map((metric) => (
            <div className="model-metric" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small>{metric.detail}</small>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
