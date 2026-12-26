/**
 * Shared Risk Score & Category Score helpers aligned with backend riskAssessmentService.js
 * Scale: 0.0 - 10.0 (Lower = fewer privacy concerns, Higher = more privacy concerns)
 * 0.0 - 3.0  -> Low Risk
 * 3.1 - 6.0  -> Moderate Risk
 * 6.1 - 10.0 -> High / Very High Risk
 */

export function getRiskLevelFromScore(score) {
  const num = typeof score === 'number' ? score : parseFloat(score);
  if (Number.isNaN(num)) return 'Moderate';
  if (num <= 3.0) return 'Low';
  if (num <= 6.0) return 'Moderate';
  return 'High';
}

export function getRiskRatingInfo(score, explicitRiskLevel = null) {
  const num = typeof score === 'number' ? score : parseFloat(score);
  const normLevel = (explicitRiskLevel || '').toLowerCase();

  if (normLevel === 'low' || (!Number.isNaN(num) && num <= 3.0 && !normLevel)) {
    return {
      level: 'Low',
      rating: 'Low Privacy Risk',
      recommendationStatus: 'Safe to Use',
      recommendationType: 'success',
    };
  }
  if (normLevel === 'high' || normLevel === 'very high' || (!Number.isNaN(num) && num > 6.0 && !normLevel)) {
    return {
      level: normLevel === 'very high' ? 'Very High' : 'High',
      rating: normLevel === 'very high' ? 'Very High Risk' : 'High Privacy Risk',
      recommendationStatus: 'High Privacy Risk',
      recommendationType: 'danger',
    };
  }
  return {
    level: 'Moderate',
    rating: 'Moderate Risk',
    recommendationStatus: 'Proceed with Caution',
    recommendationType: 'warning',
  };
}

export function normalizeCategoryScore(rawValue) {
  if (rawValue === null || rawValue === undefined) return null;
  const raw = typeof rawValue === 'object' ? rawValue.score : rawValue;
  const num = typeof raw === 'number' ? raw : parseFloat(raw);
  if (!Number.isFinite(num)) return null;
  // riskAssessmentService stores 0-100 integers; convert to 0.0-10.0 display scale
  const scaled = num > 10 ? num / 10 : num;
  return Math.round(Math.min(10, Math.max(0, scaled)) * 10) / 10;
}

export function parseCategoryScores(catScores) {
  if (!catScores || typeof catScores !== 'object') {
    return {
      collection: null,
      sharing: null,
      tracking: null,
      retention: null,
      rights: null,
      security: null,
    };
  }

  return {
    collection: normalizeCategoryScore(catScores.dataCollection ?? catScores.data_collection),
    sharing: normalizeCategoryScore(catScores.dataSharing ?? catScores.data_sharing),
    tracking: normalizeCategoryScore(catScores.tracking ?? catScores.tracking_cookies),
    retention: normalizeCategoryScore(catScores.retention ?? catScores.data_retention),
    rights: normalizeCategoryScore(catScores.userRights ?? catScores.user_rights),
    security: normalizeCategoryScore(catScores.security ?? catScores.security_encryption),
  };
}

export function getInsightRiskBadge(catScore, explicitRiskLevel) {
  if (explicitRiskLevel) {
    const lower = explicitRiskLevel.toLowerCase();
    if (lower.includes('low')) return 'low';
    if (lower.includes('high')) return 'high';
    return 'medium';
  }
  if (catScore === null || catScore === undefined) return 'medium';
  if (catScore <= 3.0) return 'low';
  if (catScore <= 6.0) return 'medium';
  return 'high';
}
