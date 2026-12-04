import React from "react";

export default function ChurnPredictionResult({ result }) {
  if (!result) return null;

  const churnProbability = Math.min(1, Math.max(0, Number(result.churn_probability) || 0));
  const isChurned = Number(result.churn_prediction) === 1;
  const predictionConfidence = Math.max(churnProbability, 1 - churnProbability);
  const churnTone = isChurned ? "high" : "low";

  return (
    <div className={`prediction-result prediction-result-${churnTone}`}>
      <div className="result-top">
        <div>
          <span className="field-label">PREDICTED CUSTOMER STATUS</span>
          <h3>{result.churn_label}</h3>
        </div>
        <div className="probability">
          <strong>{(predictionConfidence * 100).toFixed(1)}%</strong>
          <small>Prediction confidence</small>
        </div>
      </div>
      <div className="probability-track">
        <i style={{ width: `${predictionConfidence * 100}%` }} />
      </div>
      <div className="prediction-confidence-details">
        <span>Predicted class: <b>{result.churn_label}</b></span>
        <span>Churn probability: <b>{(churnProbability * 100).toFixed(1)}%</b></span>
      </div>
      <p className="probability-note">Confidence is the model’s estimated probability for the predicted class (the higher of the two class probabilities). It is not a guarantee that the prediction is correct.</p>
      <p className="result-explanation">
        {isChurned
          ? "This customer is predicted to leave. Consider taking retention actions."
          : "This customer is predicted to stay. Keep maintaining their engagement."}
      </p>
    </div>
  );
}
