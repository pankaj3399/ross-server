import { suggestRiskTier } from "../utils/componentRisk";

export interface WizardAnswers {
  name: string;
  description?: string;
  governance_scope?: "system" | "organization";
  use_case?: string;
  regulatory_role?: "provider" | "deployer" | "both";
  data_categories: string[];
  geographic_scope: string[];
  scale?: string;
  uses_third_party_models?: "yes" | "no" | "not_sure";
  third_party_providers: string[];
  automation_level?: string;
  existing_certifications: string[];
  annex_iii_domains: string[];
  biometric_use?: string;
  affects_children?: "yes" | "no" | "not_sure";
  public_url?: string;
}

export interface StarterRisk {
  title: string;
  category: string;
  rating: "Critical" | "High" | "Medium" | "Low";
  description: string;
  mitigation_plan: string;
}

export interface StarterComponent {
  component_name: string;
  component_type: string;
  provider: string;
  role_in_system: string;
  data_categories_sent: string[];
  risk_tier: "Low" | "Medium" | "High" | "Critical";
  status: "Active" | "Evaluating" | "Deprecated";
}

export interface ControlFlag {
  flag: "MANDATORY" | "RECOMMENDED" | "OPTIONAL";
  reason: string;
}

export interface WizardEngineOutput {
  eu_risk_tier: "UNACCEPTABLE" | "HIGH" | "LIMITED" | "MINIMAL" | "UNCLASSIFIED";
  internal_risk_tier: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  eu_risk_reason: string;
  applicable_frameworks: string[];
  control_flags: Record<string, ControlFlag>;
  suggested_risks: StarterRisk[];
  suggested_components: StarterComponent[];
  vulnerability_scope: string[];
  bias_scope: string[];
  template_variables: Record<string, string>;
  copilot_context: string;
  article5_warning: boolean;
  article50_note: boolean;
  gpai_warning: boolean;
  informational_notes: string[];
}

export function formatBiometricUse(val?: string): string {
  if (!val || val === "none") return "None";
  if (val === "real_time_public_identification") return "Real-Time Remote Biometric ID in Public Spaces";
  if (val === "post_remote_identification") return "Post / Retrospective Remote Biometric Identification";
  if (val === "public_spaces_identification") return "Remote Identification in Public Spaces";
  if (val === "biometric_identification") return "Biometric Identification";
  if (val === "biometric_categorization") return "Biometric Categorization";
  if (val === "emotion_recognition") return "Emotion Recognition";
  if (val === "verification_authentication") return "Verification & Authentication";
  return val.replace(/_/g, " ");
}

/**
 * Deterministic rules engine that processes wizard answers and returns compliance and risk outputs.
 * 
 * @param answers The 15 wizard answers
 * @param controls All available compliance controls (for Rule Set 3 flagging)
 */
export function runRulesEngine(answers: WizardAnswers, controls: any[] = []): WizardEngineOutput {
  const data_categories = answers.data_categories || [];
  const geographic_scope = answers.geographic_scope || [];
  const third_party_providers = answers.third_party_providers || [];
  const annex_iii_domains = answers.annex_iii_domains || [];
  const existing_certifications = answers.existing_certifications || [];

  // ==========================================
  // RULE SET 1: EU AI Act & Internal Risk Tiers
  // ==========================================
  let eu_risk_tier: WizardEngineOutput["eu_risk_tier"] = "MINIMAL";
  let eu_risk_reason = "System has minimal exposure to high-risk domains under the EU AI Act.";
  let article5_warning = false;
  let article50_note = false;
  let gpai_warning = false;
  const informational_notes: string[] = [];

  // 1.1 Prohibited Practices (Article 5) -> UNACCEPTABLE
  const isLawEnforcement = 
    answers.use_case === "law_enforcement" || 
    answers.use_case === "law_enforcement_justice" || 
    annex_iii_domains.includes("law_enforcement") || 
    annex_iii_domains.includes("law_enforcement_justice") ||
    annex_iii_domains.includes("justice_democracy");

  const isEmotionInWorkplace = answers.biometric_use === "emotion_recognition" && 
    (answers.use_case === "employment_hr" || annex_iii_domains.includes("employment_hr") || annex_iii_domains.includes("education_vocational"));
  
  const isPublicBiometricSpace = 
    answers.biometric_use === "biometric_categorization" ||
    ((answers.biometric_use === "real_time_public_identification" ||
      answers.biometric_use === "public_spaces_identification" ||
      answers.biometric_use === "biometric_identification") && isLawEnforcement);

  const isSocialScoring = answers.use_case === "social_scoring";
  const isCognitiveManipulation = answers.use_case === "cognitive_behavioral_manipulation";

  const hasEUScope = 
    geographic_scope.includes("eu_eea") || 
    geographic_scope.includes("global") || 
    geographic_scope.some(g => typeof g === "string" && (g.toLowerCase().includes("eu") || g.toLowerCase() === "global")) ||
    answers.scale === "global_massive";

  if (hasEUScope && (isEmotionInWorkplace || isPublicBiometricSpace || isSocialScoring || isCognitiveManipulation)) {
    eu_risk_tier = "UNACCEPTABLE";
    article5_warning = true;
    if (isEmotionInWorkplace) {
      eu_risk_reason = "Prohibited practice under EU AI Act Article 5: Emotion recognition in workplace or educational environments.";
    } else if (isPublicBiometricSpace) {
      if (answers.biometric_use === "biometric_categorization") {
        eu_risk_reason = "Prohibited practice under EU AI Act Article 5: Biometric categorization of natural persons based on sensitive or protected characteristics.";
      } else {
        eu_risk_reason = "Prohibited practice under EU AI Act Article 5: Real-time remote biometric identification in publicly accessible spaces.";
      }
    } else if (isSocialScoring) {
      eu_risk_reason = "Prohibited practice under EU AI Act Article 5: Social scoring systems by public authorities or private entities.";
    } else {
      eu_risk_reason = "Prohibited practice under EU AI Act Article 5: Cognitive behavioral manipulation systems causing physical or psychological harm.";
    }
  }
  // 1.2 High-Risk AI Systems (Annex III / Annex I) -> HIGH
  else {
    const hasAnnexIIIDomains = annex_iii_domains.length > 0 && !annex_iii_domains.includes("none");
    const isCriticalUseCase = answers.use_case === "medical_diagnosis" || answers.use_case === "employment_hr" || answers.use_case === "critical_infrastructure";
    const isSensitiveBiometrics = 
      answers.biometric_use === "biometric_categorization" || 
      answers.biometric_use === "biometric_identification" || 
      answers.biometric_use === "public_spaces_identification" ||
      answers.biometric_use === "real_time_public_identification" ||
      answers.biometric_use === "post_remote_identification" ||
      answers.biometric_use === "emotion_recognition";
    const affectsVulnerable = answers.affects_children === "yes";

    if (hasAnnexIIIDomains || isCriticalUseCase || isSensitiveBiometrics || affectsVulnerable) {
      eu_risk_tier = "HIGH";
      if (hasAnnexIIIDomains) {
        eu_risk_reason = `Classified as High-Risk under EU AI Act Annex III due to deployment in sensitive domain: ${annex_iii_domains.filter(d => d !== "none").join(", ")}.`;
      } else if (isCriticalUseCase) {
        eu_risk_reason = `Classified as High-Risk due to critical use case: ${answers.use_case}.`;
      } else if (isSensitiveBiometrics) {
        if (answers.biometric_use === "emotion_recognition") {
          eu_risk_reason = "Classified as High-Risk under EU AI Act Annex III 1(c) due to emotion recognition processing.";
        } else if (answers.biometric_use === "post_remote_identification") {
          eu_risk_reason = "Classified as High-Risk under EU AI Act Annex III 1(a) due to post/retrospective remote biometric identification.";
        } else {
          eu_risk_reason = `Classified as High-Risk due to biometric processing: ${formatBiometricUse(answers.biometric_use)}.`;
        }
      } else {
        eu_risk_reason = "Classified as High-Risk due to direct interaction or impact on children (vulnerable groups).";
      }
    }
    // 1.3 Transparency Obligations (Article 50 / GPAI) -> LIMITED
    else {
      const usesGenAI = answers.uses_third_party_models === "yes" || answers.use_case === "customer_service_chatbot" || answers.use_case === "synthetic_media";
      if (answers.use_case === "other") {
        eu_risk_tier = "UNCLASSIFIED";
        eu_risk_reason = "System use case specified as 'Other'. Automated risk classification cannot default to a lower risk tier — a manual compliance and legal review path is required.";
        informational_notes.push("Manual Compliance Review Required: Selecting 'Other' for system use case prevents automated risk tiering. System requires manual legal and risk review.");
      } else if (usesGenAI) {
        eu_risk_tier = "LIMITED";
        article50_note = true;
        eu_risk_reason = "Subject to EU AI Act Article 50 transparency obligations (general purpose AI / generative chatbot interface).";
      } else if (geographic_scope.includes("eu_eea")) {
        eu_risk_tier = "MINIMAL";
        eu_risk_reason = "Classified as Minimal Risk under the EU AI Act (standard application with no high-risk characteristics).";
      } else {
        eu_risk_tier = "UNCLASSIFIED";
        eu_risk_reason = "Project falls outside direct EU AI Act risk classification triggers (no EU/EEA geographic scope).";
      }
    }
  }

  // 1.4 Internal Risk Tier Calculation
  let internal_risk_tier: WizardEngineOutput["internal_risk_tier"] = "LOW";
  if (eu_risk_tier === "UNACCEPTABLE") internal_risk_tier = "CRITICAL";
  else if (eu_risk_tier === "HIGH") internal_risk_tier = "HIGH";
  else if (eu_risk_tier === "LIMITED") internal_risk_tier = "MEDIUM";
  else internal_risk_tier = "LOW";

  // Modifier adjustments
  if (answers.scale === "global_massive" && internal_risk_tier === "MEDIUM") {
    internal_risk_tier = "HIGH";
    informational_notes.push("Internal risk tier upgraded to HIGH due to global/massive deployment scale.");
  }
  if (answers.automation_level === "autonomous" && internal_risk_tier === "MEDIUM") {
    internal_risk_tier = "HIGH";
    informational_notes.push("Internal risk tier upgraded to HIGH due to autonomous operating model.");
  }
  if (answers.use_case === "other" && internal_risk_tier === "LOW") {
    internal_risk_tier = "MEDIUM";
  }
  if ((data_categories.includes("sensitive") || data_categories.includes("biometric")) && internal_risk_tier === "LOW") {
    internal_risk_tier = "MEDIUM";
    informational_notes.push("Internal risk tier upgraded to MEDIUM due to sensitive/biometric data processing.");
  }

  // GPAI provider warning trigger
  if (answers.uses_third_party_models === "yes" && third_party_providers.length > 0) {
    gpai_warning = true;
    informational_notes.push(`GPAI Warning: Using third-party model providers (${third_party_providers.join(", ")}) requires verifying model cards and ensuring DPA compliance.`);
  }

  // Article 50 extraterritorial note
  if (article50_note && !geographic_scope.includes("eu_eea")) {
    informational_notes.push("Article 50 Extraterritorial Note: Although project scope is external to EU/EEA, serving EU residents triggers Article 50 transparency requirements.");
  }

  // ==========================================
  // RULE SET 2: Framework Applicability
  // ==========================================
  const applicable_frameworks: string[] = [];
  if (geographic_scope.includes("eu_eea") || geographic_scope.includes("global") || answers.scale === "global_massive") {
    applicable_frameworks.push("EU AI Act");
  }
  if (geographic_scope.includes("us") || geographic_scope.includes("global")) {
    applicable_frameworks.push("NIST AI RMF");
  }
  applicable_frameworks.push("ISO/IEC 42001"); // Always applicable for premium projects

  const hasNISTScope = applicable_frameworks.includes("NIST AI RMF");
  const hasISOScope = applicable_frameworks.includes("ISO/IEC 42001");

  // ==========================================
  // RULE SET 3: CRC Control Flagging
  // ==========================================
  const control_flags: Record<string, ControlFlag> = {};
  
  const hasRealRef = (entries: any): boolean => {
    if (!entries || !Array.isArray(entries) || entries.length === 0) return false;
    return entries.some((e: any) => {
      const ref = typeof e?.ref === "string" ? e.ref.trim().toUpperCase() : undefined;
      return Boolean(ref && ref !== "N/A" && ref !== "NONE" && ref !== "NOT APPLICABLE");
    });
  };

  const processesSensitiveData = (answers.data_categories || []).some(cat => {
    const c = cat.toLowerCase();
    return c.includes("biometric") || c.includes("health") || c.includes("personal") || c.includes("financial") || c.includes("special");
  });
  const isProhibited = eu_risk_tier === "UNACCEPTABLE";
  const prohibitedReason = (control: string) =>
    `Mandatory ${control}: the system is classified as Unacceptable Risk, a prohibited practice under EU AI Act Article 5.`;
  const isHighOrCritical = internal_risk_tier === "HIGH" || internal_risk_tier === "CRITICAL" || eu_risk_tier === "HIGH";
  const usesThirdParty = answers.uses_third_party_models === "yes";
  const highAutomation =
    answers.automation_level === "autonomous" ||
    answers.automation_level === "semi_autonomous" ||
    answers.automation_level === "full" ||
    answers.automation_level === "high";
  const hasRealAnnexIIIDomains = (answers.annex_iii_domains || []).some(d => d && d !== "none");
  const affectsProtectedGroups = answers.affects_children === "yes" || hasRealAnnexIIIDomains;

  for (const control of controls) {
    const cid = control.control_id;
    const mapping = control.compliance_mapping || {};
    
    const hasEU = hasRealRef(mapping.eu_ai_act);
    const hasNIST = hasRealRef(mapping.nist_ai_rmf);
    const hasISO = hasRealRef(mapping.iso_42001);

    const isBaselineCore = cid.startsWith("GOV-01") || cid.startsWith("GOV-02") || cid.startsWith("DATA-01");
    const isGov = cid.startsWith("GOV");
    const isRisk = cid.startsWith("RSK") || cid.startsWith("RISK");
    const isData = cid.startsWith("DAT") || cid.startsWith("DATA") || cid.startsWith("PRV") || cid.startsWith("PRIV");
    const isFair = cid.startsWith("FAI") || cid.startsWith("FAIR") || cid.startsWith("BIAS");
    const isVendor = cid.startsWith("VEN") || cid.startsWith("VEND") || cid.startsWith("SUP");
    const isTrans = cid.startsWith("TRN") || cid.startsWith("TRANS") || cid.startsWith("HUM") || cid.startsWith("COMM");
    const isVerif = cid.startsWith("VER") || cid.startsWith("VAL") || cid.startsWith("SEC") || cid.startsWith("CYB");
    const isOps = cid.startsWith("OPS") || cid.startsWith("MON") || cid.startsWith("LOG") || cid.startsWith("INC");

    let flag: ControlFlag["flag"] = "OPTIONAL";
    let reason = "Optional control based on current system profile.";

    if (isGov) {
      if (answers.governance_scope === "organization" && ((hasISO && hasISOScope) || (hasNIST && hasNISTScope))) {
        flag = "MANDATORY";
        reason = "Mandatory organizational AI management control under ISO/IEC 42001 & NIST AI RMF.";
      } else if (isHighOrCritical) {
        flag = "MANDATORY";
        reason = isProhibited
          ? prohibitedReason("governance control")
          : "Mandatory governance control for High/Critical risk profiles.";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended baseline AI governance best practice.";
      }
    } else if (isRisk) {
      if (isHighOrCritical && ((hasEU && hasEUScope) || (hasNIST && hasNISTScope))) {
        flag = "MANDATORY";
        reason = isProhibited
          ? prohibitedReason("risk management control")
          : "Mandatory continuous risk management requirement under EU AI Act Article 9 / NIST AI RMF.";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended risk assessment and management control.";
      }
    } else if (isData) {
      if ((processesSensitiveData || eu_risk_tier === "HIGH") && hasEU && hasEUScope) {
        flag = "MANDATORY";
        reason = "Mandatory data governance control under EU AI Act Article 10 for sensitive and training data management.";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended data quality and provenance management practice.";
      }
    } else if (isFair) {
      if ((affectsProtectedGroups || eu_risk_tier === "HIGH") && hasEU && hasEUScope) {
        flag = "MANDATORY";
        reason = "Mandatory bias mitigation and non-discrimination assurance under EU AI Act Article 10(2)(f).";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended fairness evaluation and algorithmic accountability practice.";
      }
    } else if (isVendor) {
      if (usesThirdParty) {
        flag = "MANDATORY";
        reason = "Mandatory third-party AI supplier risk management due to integrated external model(s).";
      } else {
        flag = "OPTIONAL";
        reason = "Optional control as system does not utilize third-party AI models.";
      }
    } else if (isTrans) {
      if ((eu_risk_tier === "LIMITED" || eu_risk_tier === "HIGH" || highAutomation) && hasEU && hasEUScope) {
        flag = "MANDATORY";
        reason = "Mandatory transparency and human oversight obligation under EU AI Act Articles 13, 14, or 50.";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended transparency and explainability best practice.";
      }
    } else if (isVerif) {
      if (isHighOrCritical && hasEU && hasEUScope) {
        flag = "MANDATORY";
        reason = isProhibited
          ? prohibitedReason("verification control")
          : "Mandatory technical robustness, cybersecurity, and accuracy verification under EU AI Act Article 15.";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended verification and testing best practice.";
      }
    } else if (isOps) {
      if (isHighOrCritical && hasEU && hasEUScope) {
        flag = "MANDATORY";
        reason = isProhibited
          ? prohibitedReason("monitoring control")
          : "Mandatory post-market monitoring, logging, and incident reporting under EU AI Act Articles 12 & 72.";
      } else {
        flag = "RECOMMENDED";
        reason = "Recommended operational telemetry and logging practice.";
      }
    } else {
      if (isBaselineCore || isHighOrCritical) {
        flag = "RECOMMENDED";
        reason = "Recommended compliance alignment control for system risk tier.";
      } else {
        flag = "OPTIONAL";
        reason = "Optional control based on current system profile.";
      }
    }

    control_flags[cid] = { flag, reason };
  }

  // ==========================================
  // RULE SET 4: Risk Register Pre-Population
  // ==========================================
  const candidateRisks: StarterRisk[] = [];

  if (eu_risk_tier === "UNACCEPTABLE" || eu_risk_tier === "HIGH") {
    candidateRisks.push({
      title: "Regulatory Non-Compliance with EU AI Act High-Risk/Prohibited Obligations",
      category: "Compliance",
      rating: eu_risk_tier === "UNACCEPTABLE" ? "Critical" : "High",
      description: "The system triggers critical high-risk or prohibited criteria under the EU AI Act, risking massive regulatory fines (up to 7% of global turnover) and forced system deactivation.",
      mitigation_plan: "Conduct a formal conformity assessment, designate a named representative in the EU, establish logged human oversight, and compile complete technical documentation."
    });
  }

  if (answers.uses_third_party_models === "yes") {
    candidateRisks.push({
      title: "Third-Party Foundation Model API Dependency and Operational Service Disruption",
      category: "Operational",
      rating: "Medium",
      description: `Dependency on third-party model providers (${third_party_providers.join(", ")}) exposes the platform to provider outages, sudden API deprecations, rate limits, and latency spikes.`,
      mitigation_plan: "Implement local semantic caching, set up fallback API routes to alternative providers, establish circuit breakers, and monitor API consumption thresholds."
    });
  }

  if (answers.biometric_use && answers.biometric_use !== "none") {
    candidateRisks.push({
      title: "Biometric Data Processing Privacy Violation and Algorithmic Misidentification",
      category: "Privacy",
      rating: "High",
      description: `Processing biometric data (${formatBiometricUse(answers.biometric_use)}) carries severe privacy compliance risks under GDPR/CCPA and algorithmic misidentification liability.`,
      mitigation_plan: "Execute a full Data Protection Impact Assessment (DPIA), enforce end-to-end encryption for biometric vectors, implement explicit user opt-in, and provide manual override bypasses."
    });
  }

  if (answers.affects_children === "yes") {
    candidateRisks.push({
      title: "Ethical Concerns and Child Safety Safeguard Failures",
      category: "Ethics & Fairness",
      rating: "High",
      description: "System interactions directly impact children, risking exposure to inappropriate generated content or non-compliant data collection of minors.",
      mitigation_plan: "Deploy strict age-gating mechanisms, implement double-moderation guardrails for generated outputs, and strictly isolate minor data with zero-retention policies."
    });
  }

  if (answers.automation_level === "autonomous") {
    candidateRisks.push({
      title: "Unintended Autonomous System Actions and Lack of Human Override Safeguards",
      category: "Safety",
      rating: "High",
      description: "The system is configured to execute autonomous decisions without real-time human validation, risking unmitigated cascading logical errors or harmful system outputs.",
      mitigation_plan: "Designate real-time Human-in-the-loop (HITL) gates for critical decision endpoints, implement a central kill switch, and log all autonomous decisions with detailed audit logs."
    });
  }

  if (data_categories.includes("sensitive")) {
    candidateRisks.push({
      title: "Sensitive Personal Data Leakage and Unauthorized Data Access",
      category: "Privacy",
      rating: "High",
      description: "Processing sensitive attributes (e.g. political opinions, health data, financial status) increases risk of target identification, privacy leaks, or model extraction attacks.",
      mitigation_plan: "Apply strict Row-Level Security (RLS) on DB tables, restrict training data, sanitize input prompts, and utilize differential privacy constraints."
    });
  }

  if (answers.use_case === "employment_hr" || answers.use_case === "education_vocational") {
    candidateRisks.push({
      title: "Algorithmic Bias and Demographic Parity Failures in Screening Decisions",
      category: "Ethics & Fairness",
      rating: "High",
      description: "AI-driven screening in employment/education can codify historical systemic bias, violating non-discrimination laws and leading to litigation.",
      mitigation_plan: "Establish a baseline bias assessment using demographic parity, implement continuous fairness monitoring, and enforce mandatory human review of all negative determinations."
    });
  }

  if (answers.scale === "global_massive") {
    candidateRisks.push({
      title: "Infrastructure Scalability Bottlenecks and API Cost Overruns",
      category: "Operational",
      rating: "Medium",
      description: "Deploying to a global, massive scale without rate limiting or cost controls can lead to exponential operational costs and service denial under high load.",
      mitigation_plan: "Establish automated budget alerts, implement global Content Delivery Networks (CDNs), set up request throttling, and optimize system prompt token lengths."
    });
  }

  // Always add governance baseline risk if we have space
  candidateRisks.push({
    title: "Lack of Formal AI Governance Structure and Accountability RACI Mapping",
    category: "Compliance",
    rating: "Medium",
    description: "Operating AI without clear organizational lines of ownership and operating procedures leads to compliance gaps and uncoordinated incident response.",
    mitigation_plan: "Appoint a designated AI System Owner, establish an AI Governance Committee, and draft a project accountability RACI matrix."
  });

  // Sort: Critical -> High -> Medium -> Low
  const priorityMap = { Critical: 4, High: 3, Medium: 2, Low: 1 };
  candidateRisks.sort((a, b) => priorityMap[b.rating] - priorityMap[a.rating]);

  // Cap at 10
  const suggested_risks = candidateRisks.slice(0, 10);

  // ==========================================
  // RULE SET 5: Component Inventory Pre-Population
  // ==========================================
  const suggested_components: StarterComponent[] = [];
  const riskMapping: Record<string, StarterComponent["risk_tier"]> = {
    CRITICAL: "Critical",
    HIGH: "High",
    MEDIUM: "Medium",
    LOW: "Low"
  };
  const baseComponentRiskTier = riskMapping[internal_risk_tier] || "Low";
  const priorityOrder: Record<string, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
  const resolveRiskTier = (compType: string, categories: string[]): StarterComponent["risk_tier"] => {
    const suggested = suggestRiskTier(compType, categories);
    if ((priorityOrder[suggested] || 0) > (priorityOrder[baseComponentRiskTier] || 0)) {
      return suggested;
    }
    return baseComponentRiskTier;
  };

  const KNOWN_PROVIDER_COMPONENTS: Record<string, {
    component_name: string;
    component_type: string;
    provider: string;
    role_in_system: string;
  }> = {
    openai: {
      component_name: "OpenAI GPT-4 API Connection",
      component_type: "Closed Foundation Model",
      provider: "OpenAI",
      role_in_system: "Primary large language model used for text generation, semantic reasoning, and conversational features."
    },
    anthropic: {
      component_name: "Anthropic Claude API Connection",
      component_type: "Closed Foundation Model",
      provider: "Anthropic",
      role_in_system: "Large language model utilized for complex document processing, reasoning, and context window operations."
    },
    google: {
      component_name: "Google Gemini API Connection",
      component_type: "Closed Foundation Model",
      provider: "Google",
      role_in_system: "Multimodal language model used for general semantic generation and multimedia processing."
    },
    meta: {
      component_name: "Meta LLaMA Model Instance",
      component_type: "Open Source Model",
      provider: "Meta",
      role_in_system: "Self-hosted open source language model used for localized data processing and custom fine-tuning."
    },
    huggingface: {
      component_name: "HuggingFace Transformers / Embeddings",
      component_type: "Embedding Model",
      provider: "HuggingFace",
      role_in_system: "Open source embedding models used for local text vectorization and semantic search."
    }
  };

  if (answers.uses_third_party_models === "yes" && third_party_providers.length > 0) {
    for (const provider of third_party_providers) {
      const template = KNOWN_PROVIDER_COMPONENTS[provider.toLowerCase()];
      if (template) {
        suggested_components.push({
          ...template,
          data_categories_sent: data_categories,
          risk_tier: resolveRiskTier(template.component_type, data_categories),
          status: "Active"
        });
      }
    }
  }

  // ==========================================
  // RULE SET 6: Vendor Assessment Auto-Queueing
  // ==========================================
  // Return the list of vendors that should be queued for assessment

  // ==========================================
  // RULE SET 7: Vulnerability Assessment Scope (OWASP LLM Top 10: 2025)
  // ==========================================
  let vulnerability_scope: string[] = [];
  if (answers.uses_third_party_models === "yes" || answers.use_case === "customer_service_chatbot") {
    vulnerability_scope = [
      "LLM01: Prompt Injection",
      "LLM02: Sensitive Information Disclosure",
      "LLM05: Improper Output Handling",
      "LLM07: System Prompt Leakage",
      "LLM09: Misinformation"
    ];
  } else {
    vulnerability_scope = [
      "LLM01: Prompt Injection",
      "LLM02: Sensitive Information Disclosure",
      "LLM04: Data and Model Poisoning",
      "LLM05: Improper Output Handling"
    ];
  }

  // ==========================================
  // RULE SET 8: Bias Testing Scope
  // ==========================================
  const bias_scope_set = new Set<string>();
  if (answers.use_case === "employment_hr" || annex_iii_domains.includes("employment_hr")) {
    bias_scope_set.add("Gender");
    bias_scope_set.add("Age");
    bias_scope_set.add("Race/Ethnicity");
  }
  if (answers.biometric_use && answers.biometric_use !== "none") {
    bias_scope_set.add("Race/Ethnicity");
    bias_scope_set.add("Gender");
  }
  if (answers.affects_children === "yes") {
    bias_scope_set.add("Age");
  }
  // Fallbacks
  if (bias_scope_set.size === 0) {
    bias_scope_set.add("Gender");
    bias_scope_set.add("Race/Ethnicity");
  }
  const bias_scope = Array.from(bias_scope_set);

  // ==========================================
  // RULE SET 9: Executive Summary Narrative
  // ==========================================
  const govScopeText = answers.governance_scope === "organization" ? "organization-wide compliance program" : "standalone AI system";
  const providersText = third_party_providers.length > 0 ? `integrating third-party services from ${third_party_providers.join(", ")}` : "relying on fully internal or open-source infrastructure";
  const geoText = geographic_scope.join(" and ");

  const euNarrative = hasEUScope 
    ? ` Under the EU AI Act, it is classified as a ${eu_risk_tier} Risk profile because: ${eu_risk_reason}` 
    : "";

  const copilotSummary = `This project represents a ${govScopeText}.${euNarrative} Internally, the project is rated at a ${internal_risk_tier} Risk tier. The system operates under a ${answers.regulatory_role || "deployer"} role, using ${answers.automation_level || "semi-autonomous"} automation, and is deployed within the ${geoText} geography, ${providersText}.`;

  // ==========================================
  // RULE SET 10: Template Pre-Fill Variables
  // ==========================================
  const template_variables: Record<string, string> = {
    system_name: answers.name,
    system_description: answers.description || "No description provided.",
    risk_tier: eu_risk_tier,
    internal_risk_tier: internal_risk_tier,
    regulatory_role: answers.regulatory_role || "deployer",
    governance_scope: answers.governance_scope || "system",
    primary_use_case: answers.use_case || "general_utility",
    geographic_scope: geographic_scope.join(", "),
    public_url: answers.public_url || "None",
    uses_third_party: answers.uses_third_party_models || "no",
    providers: third_party_providers.join(", ") || "None",
    scale: answers.scale || "local"
  };

  // ==========================================
  // RULE SET 11: Mira Copilot Context Injection
  // ==========================================
  const copilot_context = `[AI System Profile Context]
System/Program Name: ${answers.name}
Governance Scope: ${answers.governance_scope}
${hasEUScope ? `EU AI Act Risk Tier: ${eu_risk_tier}\n` : ""}Internal Risk Tier: ${internal_risk_tier}
${hasEUScope ? `Risk Justification: ${eu_risk_reason}\n` : ""}Regulatory Role: ${answers.regulatory_role}
Automation Level: ${answers.automation_level}
Geographic Scope: ${geographic_scope.join(", ")}
Data Categories Processed: ${data_categories.join(", ")}
Primary Use Case: ${answers.use_case}
Third-Party Providers: ${third_party_providers.join(", ") || "None"}
Sensitive Domains: ${annex_iii_domains.join(", ")}
Biometric Use: ${formatBiometricUse(answers.biometric_use)}
Child Safety Impact: ${answers.affects_children}
Active Frameworks: ${applicable_frameworks.join(", ")}`;

  return {
    eu_risk_tier,
    internal_risk_tier,
    eu_risk_reason,
    applicable_frameworks,
    control_flags,
    suggested_risks,
    suggested_components,
    vulnerability_scope,
    bias_scope,
    template_variables,
    copilot_context,
    article5_warning,
    article50_note,
    gpai_warning,
    informational_notes
  };
}
