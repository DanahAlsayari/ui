import React from "react";
import { modelResults } from "../data";

export default function ChurnPredictionResult({ result }) {
  if (!result) return null;

  const rawChurnProbability = Number(result.churn_probability);
  const churnProbability = Number.isFinite(rawChurnProbability)
    ? Math.min(1, Math.max(0, rawChurnProbability))
    : 0;
  const isChurned = Number(result.churn_prediction) === 1;

  // Show the probability of the class actually predicted by the classifier.
  const predictedClassProbability = isChurned
    ? churnProbability
    : 1 - churnProbability;
  const churnTone = isChurned ? "high" : "low";
  const metrics = [
    { label: "Accuracy", value: modelResults[0].accuracy },
    { label: "Precision", value: modelResults[0].precision },
    { label: "Recall", value: modelResults[0].recall },
    { label: "F1-score", value: modelResults[0].f1 },
    { label: "ROC-AUC", value: modelResults[0].auc },
  ];

  return (
    <div className={`prediction-result prediction-result-${churnTone}`}>
      <div className="result-top">
        <div>
          <span className="field-label">PREDICTED CUSTOMER STATUS</span>
          <h3>{result.churn_label}</h3>
        </div>
        <div className="probability">
          <strong>{(predictedClassProbability * 100).toFixed(1)}%</strong>
          <small>Predicted-class probability</small>
        </div>
      </div>
      <div className="probability-track">
        <i style={{ width: `${predictedClassProbability * 100}%` }} />
      </div>
      <div className="prediction-confidence-details">
        <span>Predicted class: <b>{result.churn_label}</b></span>
        <span>Churn probability: <b>{(churnProbability * 100).toFixed(1)}%</b></span>
      </div>

      <div className="prediction-model-summary">
        <div className="prediction-model-heading">
          <span className="field-label">MODEL USED</span>
          <b>Logistic Regression · Baseline</b>
        </div>
        <div className="model-metrics-grid">
          {metrics.map((metric) => (
            <div className="model-metric" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
