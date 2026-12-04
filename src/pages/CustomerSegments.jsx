import React from "react";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, BrainCircuit, CheckCircle2, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { customerFields as fields, segments as fallbackSegments } from "../data";
import { PageHeading, Notice } from "../components/Layout";

const clusterColors = ["#756BF6", "#39B7A4", "#F0B75E", "#4D91D8"];
const clusterTints = ["#F3F1FF", "#EAF8F5", "#FFF7E8", "#EEF5FC"];
const clusterBorders = ["#DDD9FF", "#CDEDE5", "#F5E4BF", "#D7E7F7"];
const formatReason = (reason) => {
  if (typeof reason === "string" || typeof reason === "number") return String(reason);
  if (reason == null) return "";
  if (Array.isArray(reason)) return reason.map(formatReason).filter(Boolean).join(" · ");
  if (typeof reason === "object") {
    const preferred = reason.message || reason.reason || reason.description || reason.text;
    if (preferred) return formatReason(preferred);
    return Object.entries(reason)
      .map(([key, value]) => `${key.replaceAll("_", " ")}: ${typeof value === "object" ? JSON.stringify(value) : value}`)
      .join(" · ");
  }
  return String(reason);
};

const clusterDescriptions = {
  "High-Volume Buyers": "Customers who buy frequently and spend the most.",
  "Low-Engagement Customers": "Customers who open fewer emails and abandon more carts.",
  "Engaged Light Buyers": "Customers who purchase less often but respond well to emails.",
};

const gmmSegments = [
  { name:"One-time Buyers", customers:14813, share:14.813, churn_rate:48.6, profile:{purchase_frequency:1.00,avg_order_value:209.49,total_spent:215.09,recency_days:184,website_visits:4.49,discount_usage_rate:0.427,email_open_rate:0.475,cart_abandonment_rate:0.455,loyalty_score:54.77,engagement_score:51.02}, description:"Customers who have made one purchase, with the lowest purchase frequency and total spend among the four GMM tiers.", action:"Send a personalized second-purchase offer." },
  { name:"Occasional Buyers", customers:22046, share:22.046, churn_rate:47.8, profile:{purchase_frequency:2.45,avg_order_value:210.08,total_spent:527.54,recency_days:183,website_visits:11.73,discount_usage_rate:0.425,email_open_rate:0.473,cart_abandonment_rate:0.450,loyalty_score:54.40,engagement_score:51.17}, description:"Customers who make occasional purchases, averaging about 2.45 purchases and 527.54 in total spend.", action:"Use reminders and product recommendations to encourage repeat purchases." },
  { name:"Regular Buyers", customers:38290, share:38.290, churn_rate:46.8, profile:{purchase_frequency:8.24,avg_order_value:205.98,total_spent:1714.19,recency_days:182,website_visits:40.74,discount_usage_rate:0.425,email_open_rate:0.474,cart_abandonment_rate:0.451,loyalty_score:54.58,engagement_score:51.17}, description:"Customers with regular purchasing activity, averaging about 8.24 purchases and 1,714.19 in total spend.", action:"Recommend relevant products and maintain consistent engagement." },
  { name:"Heavy Users", customers:24851, share:24.851, churn_rate:42.6, profile:{purchase_frequency:32.03,avg_order_value:215.24,total_spent:6999.17,recency_days:183,website_visits:159.64,discount_usage_rate:0.428,email_open_rate:0.476,cart_abandonment_rate:0.450,loyalty_score:54.77,engagement_score:51.28}, description:"Customers with the highest purchase frequency, total spend, and website activity among the four GMM tiers.", action:"Recognize high-value activity with priority support and loyalty benefits." },
];

export default function CustomerSegments({ apiUrl }) {
  const [segmentData, setSegmentData] = useState(null);
  const [algorithm, setAlgorithm] = useState("kmeans");
  const [error, setError] = useState("");
  const emptyCustomer = Object.fromEntries(fields.map((field) => [field.name, ""]));
  const [formData, setFormData] = useState(emptyCustomer);
  const [touchedSliders, setTouchedSliders] = useState({});
  const [validationErrors, setValidationErrors] = useState({});
  const [result, setResult] = useState(null);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState("");
  const [filterAttribute, setFilterAttribute] = useState("email_open_rate");
  const [filterDirection, setFilterDirection] = useState("below");
  const [filterThreshold, setFilterThreshold] = useState(0.4);

  useEffect(() => {
    fetch(`${apiUrl}/api/segments`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load segment data");
        return response.json();
      })
      .then(setSegmentData)
      .catch((requestError) => setError(requestError.message));
  }, [apiUrl]);

  const rows = algorithm === "gmm" ? gmmSegments : (segmentData?.segments || fallbackSegments);
  const attributeFilters = {
    purchase_frequency: { label: "Purchase Frequency", min: 0, max: 30, step: 0.5, unit: "" },
    avg_order_value: { label: "Average Order Value", min: 0, max: 250, step: 5, unit: "" },
    total_spent: { label: "Total Spent", min: 0, max: 6000, step: 100, unit: "" },
    website_visits: { label: "Website Visits", min: 0, max: 130, step: 5, unit: "" },
    email_open_rate: { label: "Email Open Rate", min: 0, max: 1, step: 0.05, unit: "%" },
    cart_abandonment_rate: { label: "Cart Abandonment Rate", min: 0, max: 1, step: 0.05, unit: "%" },
    engagement_score: { label: "Engagement Score", min: 0, max: 100, step: 5, unit: "" },
  };
  const activeAttribute = attributeFilters[filterAttribute];
  const filteredRows = rows.filter((segment) => {
    const value = Number(segment.profile?.[filterAttribute]);
    if (!Number.isFinite(value)) return false;
    return filterDirection === "below" ? value <= filterThreshold : value >= filterThreshold;
  });
  const formatAttributeValue = (value) => activeAttribute.unit === "%"
    ? `${(Number(value) * 100).toFixed(0)}%`
    : Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 });

  const demoCustomers = {
    highVolume: { age_group:"35-44", gender:"Male", region:"Central", customer_segment:"VIP", preferred_channel:"Online", purchase_frequency:25, avg_order_value:235, total_spent:5500, recency_days:10, website_visits:125, discount_usage_rate:0.20, email_open_rate:0.47, cart_abandonment_rate:0.20, loyalty_score:85, engagement_score:80 },
    lowEngagement: { age_group:"25-34", gender:"Female", region:"West", customer_segment:"New", preferred_channel:"Mobile App", purchase_frequency:4, avg_order_value:190, total_spent:680, recency_days:180, website_visits:18, discount_usage_rate:0.70, email_open_rate:0.10, cart_abandonment_rate:0.80, loyalty_score:15, engagement_score:20 },
    engagedLight: { age_group:"18-24", gender:"Female", region:"East", customer_segment:"Returning", preferred_channel:"Online", purchase_frequency:4, avg_order_value:196, total_spent:775, recency_days:15, website_visits:20, discount_usage_rate:0.30, email_open_rate:0.85, cart_abandonment_rate:0.15, loyalty_score:65, engagement_score:85 },
  };

  // GMM uses only the 10 numeric clustering features, so these tests are
  // populated from the displayed GMM segment averages.
  const gmmDemoCustomers = {
    oneTime: { age_group:"25-34", gender:"Female", region:"Central", customer_segment:"New", preferred_channel:"Online", purchase_frequency:1, avg_order_value:209.49, total_spent:215.09, recency_days:184, website_visits:4, discount_usage_rate:0.427, email_open_rate:0.475, cart_abandonment_rate:0.455, loyalty_score:55, engagement_score:51 },
    occasional: { age_group:"25-34", gender:"Female", region:"Central", customer_segment:"Returning", preferred_channel:"Online", purchase_frequency:2, avg_order_value:210.08, total_spent:527.54, recency_days:183, website_visits:12, discount_usage_rate:0.425, email_open_rate:0.473, cart_abandonment_rate:0.450, loyalty_score:54, engagement_score:51 },
    regular: { age_group:"35-44", gender:"Male", region:"Central", customer_segment:"Returning", preferred_channel:"Online", purchase_frequency:8, avg_order_value:205.98, total_spent:1714.19, recency_days:182, website_visits:41, discount_usage_rate:0.425, email_open_rate:0.474, cart_abandonment_rate:0.451, loyalty_score:54, engagement_score:51 },
    heavy: { age_group:"35-44", gender:"Male", region:"Central", customer_segment:"VIP", preferred_channel:"Online", purchase_frequency:32, avg_order_value:215.24, total_spent:6999.17, recency_days:182, website_visits:160, discount_usage_rate:0.428, email_open_rate:0.476, cart_abandonment_rate:0.450, loyalty_score:55, engagement_score:51 },
  };

  const demoTests = algorithm === "gmm"
    ? [
        { key:"oneTime", label:"Test: One-time Buyer" },
        { key:"occasional", label:"Test: Occasional Buyer" },
        { key:"regular", label:"Test: Regular Buyer" },
        { key:"heavy", label:"Test: Heavy User" },
      ]
    : [
        { key:"highVolume", label:"Test: High-Volume Buyer" },
        { key:"lowEngagement", label:"Test: Low-Engagement" },
        { key:"engagedLight", label:"Test: Engaged Light Buyer" },
      ];

  const fillDemoCustomer = (profile) => {
    const customer = algorithm === "gmm" ? gmmDemoCustomers[profile] : demoCustomers[profile];
    const integerFields = ["recency_days", "purchase_frequency", "website_visits", "engagement_score", "loyalty_score"];
    const normalizedCustomer = Object.fromEntries(
      Object.entries(customer).map(([name, value]) => [
        name,
        integerFields.includes(name) ? Math.round(Number(value)) : value,
      ])
    );
    setFormData(normalizedCustomer);
    setTouchedSliders({ discount_usage_rate:true, email_open_rate:true, cart_abandonment_rate:true });
    setValidationErrors({});
    setResult(null);
    setPredictError("");
  };

  const updateField = (name, value, type) => {
    const numericValue = value === "" ? "" : ["recency_days", "purchase_frequency", "website_visits", "engagement_score", "loyalty_score"].includes(name) ? Math.round(Number(value)) : Number(value);
    setFormData((current) => ({ ...current, [name]: type === "select" ? value : numericValue }));
    if (type === "slider") setTouchedSliders((current) => ({ ...current, [name]: true }));
    setValidationErrors((current) => ({ ...current, [name]: "" }));
    setResult(null);
    setPredictError("");
  };

  const resetForm = () => {
    setFormData({ ...emptyCustomer });
    setTouchedSliders({});
    setValidationErrors({});
    setResult(null);
    setPredictError("");
  };

  const identifyCluster = async (event) => {
    event.preventDefault();
    const missing = {};
    fields.forEach((field) => {
      const isSlider = ["discount_usage_rate", "email_open_rate", "cart_abandonment_rate"].includes(field.name);
      if (isSlider ? !touchedSliders[field.name] : formData[field.name] === "" || formData[field.name] == null) {
        missing[field.name] = "Please fill out this field.";
      }
    });
    setValidationErrors(missing);
    setPredictError("");
    setResult(null);
    if (Object.keys(missing).length) return;
    setPredicting(true);
    try {
      const endpoint = algorithm === "gmm" ? "/api/predict/cluster/gmm" : "/api/predict/cluster";
      const response = await fetch(`${apiUrl}${endpoint}`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(
          fields.map((field) => [
            field.name,
            field.type === "select" ? formData[field.name] : Number(formData[field.name]),
          ])
        )),
      });
      const payload = await response.json();
      if (!response.ok) {
        const detail = payload.detail;
        const message = Array.isArray(detail)
          ? detail.map((item) => {
              const field = Array.isArray(item.loc) ? item.loc.filter((part) => part !== "body").join(".") : "Input";
              return String(field) + ": " + (item.msg || "Invalid value");
            }).join(" · ")
          : typeof detail === "string" ? detail : "Could not identify this customer's cluster.";
        throw new Error(message);
      }
      setResult(payload);
    } catch (requestError) {
      setPredictError(requestError.message);
    } finally {
      setPredicting(false);
    }
  };

  return (
    <>
      <PageHeading
        eyebrow="UNSUPERVISED LEARNING"
        title="Customer segments"
      />

      <div className="segment-algorithm-toolbar" style={{display:"flex",justifyContent:"flex-start",alignItems:"end",gap:12,marginBottom:18}}>
        <label className="segment-filter-control" style={{minWidth:260}}>
          <span>Choose clustering algorithm </span>
          <select value={algorithm} onChange={(event) => {
            setAlgorithm(event.target.value);
            setResult(null);
            setPredictError("");
            setError("");
            setFilterThreshold(event.target.value === "gmm" ? 0.4 : 0.4);
          }}>
            <option value="kmeans">K-Means</option>
            <option value="gmm">Gaussian Mixture Model (GMM)</option>
          </select>
        </label>
      </div>
      <section className="cluster-section">
        <div className="cluster-section-heading">
          <div><h2>Understand the Clusters</h2></div>
          {algorithm === "kmeans" ? <>
            <span className="soft-tag">K-MEANS · K = 3</span><span className="soft-tag">Silhouette = 0.099</span><span className="soft-tag">Davies–Bouldin = 2.448</span>
          </> : <>
            <span className="soft-tag">GMM · K = 4</span><span className="soft-tag">Silhouette = 0.008</span><span className="soft-tag">Davies–Bouldin = 18.561</span>
          </>}
        </div>

       

        {error && (
          <div className="error-panel">
            <AlertTriangle size={16} />
            {error} Showing the project's recorded cluster profiles.
          </div>
        )}

        <div className="segment-cards cluster-profile-cards">
          {rows.length ? rows.map((segment, index) => {
            const originalIndex = rows.findIndex((item) => item.name === segment.name);
            const color = clusterColors[originalIndex % clusterColors.length];
            const description = segment.description || clusterDescriptions[segment.name] || segment.desc;
            return (
              <article className="stat-card segment-detail" key={segment.name}>
                <div className="segment-top">
                  <b>{segment.name}</b>
                  <i style={{ background: color }} />
                </div>
                <strong>{Number(segment.customers).toLocaleString("en-US")}</strong>
                <small>customers</small>
                <div className="segment-bar">
                  <i style={{ width: `${segment.share}%`, background: color }} />
                </div>
                <div className="segment-churn">
                  <span>Share of customers</span>
                  <b>{Number(segment.share).toFixed(1)}%</b>
                </div>
                <p>{description}</p>
              </article>
            );
          }) : (
            <div className="empty-filter-state">No customer segment profiles are available.</div>
          )}
        </div>
      </section>

      <section className="cluster-section cluster-identify-section">
        <div className="cluster-section-heading">
          <div>
            <span className="section-kicker">02 · APPLY THE MODEL</span>
            <h2>Find a Customer's Cluster</h2>
            <p>Identify a customer using the selected {algorithm === "gmm" ? "Gaussian Mixture Model (GMM)" : "K-Means"} algorithm.</p>
          </div>
        </div>

        <div className="panel cluster-form-panel">
          <div className="cluster-form-intro">
            <div className="cluster-form-icon"><BrainCircuit size={19} /></div>
            <div>
              <h3>Customer information</h3>
                 <p>Enter the customer’s feature values to identify customer cluster.</p>
            </div>
            
          </div>

          <form onSubmit={identifyCluster}>
            <div className="demo-fill-actions" style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16}}>
              {demoTests.map((test) => (
                <button key={test.key} type="button" className="secondary-button" onClick={() => fillDemoCustomer(test.key)}>{test.label}</button>
              ))}
            </div>
            <div className="customer-fields cluster-customer-fields">
              {fields.map((field) => (
                <label className={`customer-field${validationErrors[field.name] ? " has-error" : ""}`} key={field.name}>
                  <span>{field.label}</span>
                  {field.type === "select" ? (
                    <select
                      value={formData[field.name]}
                      aria-invalid={Boolean(validationErrors[field.name])}
                      onChange={(event) => updateField(field.name, event.target.value, "select")}
                    >
                      <option value="">Select {field.label.toLowerCase()}</option>
                      {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  ) : ["discount_usage_rate", "email_open_rate", "cart_abandonment_rate"].includes(field.name) ? (
                    <div className="customer-slider">
                      <div className="customer-slider-heading">
                        <span>Value</span>
                        <strong>{!touchedSliders[field.name] ? "—" : Number(formData[field.name]).toFixed(2)}</strong>
                      </div>
                      <input
                        type="range"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        value={formData[field.name] === "" ? field.min : formData[field.name]}
                        aria-invalid={Boolean(validationErrors[field.name])}
                        aria-label={field.label}
                        onChange={(event) => updateField(field.name, event.target.value, "slider")}
                      />
                      <div className="customer-slider-limits">
                        <span>{field.min}</span>
                        <span>{field.max}</span>
                      </div>
                    </div>
                  ) : (
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      step={["recency_days", "purchase_frequency", "website_visits", "engagement_score", "loyalty_score"].includes(field.name) ? 1 : field.step}
                      value={formData[field.name]}
                      aria-invalid={Boolean(validationErrors[field.name])}
                      placeholder={`Range: ${Number(field.min).toLocaleString("en-US")} – ${Number(field.max).toLocaleString("en-US")}`}
                      className="range-placeholder"
                      onChange={(event) => updateField(field.name, event.target.value, "number")}
                    />
                  )}
                  {validationErrors[field.name] && <small className="field-validation-error">{validationErrors[field.name]}</small>}
                </label>
              ))}
            </div>

            <div className="cluster-form-actions">
              <button className="primary-button" type="submit" disabled={predicting}>
                {predicting ? <><LoaderCircle size={14} className="spin" /> Identifying...</> : <>Identify Customer Cluster <ArrowRight size={14} /></>}
              </button>
            </div>
          </form>

          {predictError && (
            <div className="error-panel"><AlertTriangle size={16} />{predictError}</div>
          )}

          {result && (
            algorithm === "gmm" ? (() => {
              const tier = gmmSegments.find((item) => item.name === result.cluster_name);
              const profileMetrics = [
                ["Purchase Frequency", tier?.profile.purchase_frequency, "purchases", 2],
                ["Average Order Value", tier?.profile.avg_order_value, "", 2],
                ["Total Spent", tier?.profile.total_spent, "", 2],
                ["Website Visits", tier?.profile.website_visits, "visits", 2],
                ["Recency", tier?.profile.recency_days, "days", 0],
                ["Discount Usage", tier?.profile.discount_usage_rate, "%", 1, true],
                ["Email Open Rate", tier?.profile.email_open_rate, "%", 1, true],
                ["Cart Abandonment", tier?.profile.cart_abandonment_rate, "%", 1, true],
                ["Loyalty Score", tier?.profile.loyalty_score, "", 2],
                ["Engagement Score", tier?.profile.engagement_score, "", 2],
              ];
              return (
                <div className="cluster-result-panel gmm-result-panel" style={{ "--cluster-accent": clusterColors[result.cluster] || clusterColors[0], "--cluster-tint": clusterTints[result.cluster] || clusterTints[0], "--cluster-border": clusterBorders[result.cluster] || clusterBorders[0], padding: 24, marginTop: 22 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 18, flexWrap: "wrap" }}>
                    <div className="cluster-result-top" style={{ margin: 0 }}>
                      <div className="cluster-result-check"><CheckCircle2 size={24} strokeWidth={2.5} /></div>
                      <div>
                        <span className="section-kicker">GMM PURCHASE TIER</span>
                        <h3 style={{ margin: "5px 0" }}>{result.cluster_name}</h3>
                        <p>Customer assigned to this purchase tier</p>
                      </div>
                    </div>
                    <div style={{ minWidth: 150, padding: "14px 18px", borderRadius: 14, background: "var(--cluster-tint)", border: "1px solid var(--cluster-border)", textAlign: "center" }}>
                      <span style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: ".06em", color: "var(--muted)" }}>MEMBERSHIP CONFIDENCE</span>
                      <strong style={{ display: "block", fontSize: 28, lineHeight: 1.4, color: "var(--cluster-accent)" }}>{(Number(result.confidence || 0) * 100).toFixed(1)}%</strong>
                    </div>
                  </div>

                  {tier && (
                    <>
                      <p style={{ margin: "18px 0 14px", color: "var(--muted)", lineHeight: 1.6 }}>{tier.description}</p>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 10, marginBottom: 20 }}>
                        <div className="model-metric"><span>Customers in tier</span><strong>{tier.customers.toLocaleString("en-US")}</strong></div>
                        <div className="model-metric"><span>Share of customers</span><strong>{tier.share.toFixed(1)}%</strong></div>
                      </div>
                      <div style={{ marginBottom: 20 }}>
                        <b style={{ display: "block", marginBottom: 12 }}>Average tier profile</b>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 10 }}>
                          {profileMetrics.map(([label, value, unit, digits, isRate]) => (
                            <div key={label} style={{ padding: "13px 14px", border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface, #fff)" }}>
                              <span style={{ display: "block", fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>{label}</span>
                              <strong style={{ fontSize: 17, fontWeight: 700 }}>
                                {isRate ? `${(Number(value) * 100).toFixed(digits)}%` : Number(value).toLocaleString("en-US", { maximumFractionDigits: digits })}
                                {unit && !isRate ? <small style={{ fontSize: 10, marginLeft: 4, color: "var(--muted)" }}>{unit}</small> : null}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  <div style={{ borderTop: "1px solid var(--border)", paddingTop: 18 }}>
                    <b style={{ display: "block", marginBottom: 12 }}>Membership probabilities</b>
                    <div style={{ display: "grid", gap: 11 }}>
                      {(result.probabilities || []).map((item) => (
                        <div key={item.name} style={{ display: "grid", gridTemplateColumns: "minmax(115px, 1fr) minmax(90px, 2fr) 48px", alignItems: "center", gap: 10 }}>
                          <span style={{ fontSize: 12, fontWeight: item.name === result.cluster_name ? 700 : 500 }}>{item.name}</span>
                          <div style={{ height: 8, background: "var(--border)", borderRadius: 99, overflow: "hidden" }}>
                            <i style={{ display: "block", height: "100%", width: `${Math.max(0, Math.min(100, Number(item.probability) * 100))}%`, background: item.name === result.cluster_name ? "var(--cluster-accent)" : "#AEB7C5", borderRadius: 99 }} />
                          </div>
                          <strong style={{ fontSize: 12, textAlign: "right" }}>{(Number(item.probability) * 100).toFixed(1)}%</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <small className="cluster-result-note" style={{ display: "block", marginTop: 16 }}>Tier averages and customer distribution are taken from the original Phase 2 GMM results. Membership confidence indicates the probability of belonging to this tier, not churn probability.</small>
                </div>
              );
            })() : (
              <div className="cluster-result-panel" style={{ "--cluster-accent": clusterColors[result.cluster] || clusterColors[0], "--cluster-tint": clusterTints[result.cluster] || clusterTints[0], "--cluster-border": clusterBorders[result.cluster] || clusterBorders[0] }}>
                <div className="cluster-result-top">
                  <div className="cluster-result-check"><CheckCircle2 size={24} strokeWidth={2.5} /></div>
                  <div>
                    <span className="section-kicker">MODEL ASSIGNMENT COMPLETE</span>
                    <h3>{result.cluster_name}</h3>
                    <p>Assigned by the trained K-Means · Cluster {result.cluster + 1}</p>
                  </div>
                  <span className="cluster-result-dot" style={{ background: clusterColors[result.cluster] }} />
                </div>
                <div className="cluster-result-reasons">
                  <b>Why this customer belongs to this cluster</b>
                  {(Array.isArray(result.reason) ? result.reason : result.reason ? [result.reason] : []).map((reason, index) => <p key={index}><i />{formatReason(reason)}</p>)}
                </div>
                <small className="cluster-result-note">{result.note}</small>
              </div>
            )
          )}
        </div>
      </section>
      <section className="cluster-section cluster-filter-section">
        <div className="cluster-section-heading">
          <div>
            <span className="section-kicker">03 · EXPLORE THE SEGMENTS</span>
            <h2>Filter {algorithm === "gmm" ? "GMM" : "K-Means"} Clusters by Customer Attributes</h2>
            <p>Find clusters from the selected algorithm whose average attribute values match your condition.</p>
          </div>
        </div>
        <div className="segment-filter-panel attribute-filter-panel">
          <label className="segment-filter-control">
            <span>Customer attribute</span>
            <select value={filterAttribute} onChange={(event) => {
              const next = event.target.value;
              setFilterAttribute(next);
              setFilterThreshold(attributeFilters[next].unit === "%" ? 0.4 : attributeFilters[next].max / 2);
            }}>
              {Object.entries(attributeFilters).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </select>
          </label>
          <label className="segment-filter-control">
            <span>Condition</span>
            <select value={filterDirection} onChange={(event) => setFilterDirection(event.target.value)}>
              <option value="below">Below or equal to</option>
              <option value="above">Above or equal to</option>
            </select>
          </label>
          <label className="segment-filter-control segment-attribute-threshold">
            <span>Threshold <strong>{formatAttributeValue(filterThreshold)}</strong></span>
            <input type="range" min={activeAttribute.min} max={activeAttribute.max} step={activeAttribute.step} value={filterThreshold} onChange={(event) => setFilterThreshold(Number(event.target.value))} />
            <small>Compare against each cluster’s average {activeAttribute.label.toLowerCase()}</small>
          </label>
          <div className="segment-filter-summary">
            <span className="soft-tag">{algorithm === "gmm" ? "GMM · 4 CLUSTERS" : "K-MEANS · 3 CLUSTERS"}</span>
            <span className="soft-tag">{filteredRows.length} matching clusters</span>
          </div>
        </div>
        <div className="cluster-filter-results">
          {filteredRows.length ? filteredRows.map((segment) => {
            const originalIndex = rows.findIndex((item) => item.name === segment.name);
            const color = clusterColors[originalIndex % clusterColors.length];
            const value = segment.profile?.[filterAttribute];
            return (
              <div className="cluster-filter-result" key={segment.name} style={{ "--cluster-accent": color }}>
                <i />
                <b>{segment.name}</b>
                <span>{activeAttribute.label}: {formatAttributeValue(value)}</span>
              </div>
            );
          }) : (
            <div className="empty-filter-state">No clusters match this condition. Try adjusting the attribute or threshold.</div>
          )}
        </div>
      </section>


    </>
  );
}
