import monitoringModel from '../models/monitoring.model.js';
import policyModel from '../models/policy.model.js';
import policyVersionModel from '../models/policyVersion.model.js';
import analysisModel from '../models/analysis.model.js';
import policyService from './policy.service.js';
import alertModel from '../models/alert.model.js';
import notificationService from './notification.service.js';
import policyExtractionService from './policyExtractionService.js';
import privacyFactExtractionService from './privacyFactExtractionService.js';
import riskAssessmentService from './riskAssessmentService.js';
import aiService from './ai.service.js';
import logger from '../utils/logger.js';

function formatImpactText(impact, fallbackLevel) {
  if (!impact) return String(fallbackLevel || 'Moderate');
  if (typeof impact === 'string') return impact;
  if (typeof impact === 'object') {
    const rating = impact.rating || impact.level || '';
    const explanation = impact.explanation || impact.reason || impact.summary || '';
    if (rating && explanation) return `${rating}: ${explanation}`;
    return explanation || rating || String(fallbackLevel || 'Moderate');
  }
  return String(impact);
}

export const monitoringService = {
  // Enable monitoring for a policy
  async enable({ policyId, userId, frequency = 'weekly' }) {
    const policy = await policyModel.findById(policyId);
    if (!policy || (policy.user_id && policy.user_id !== userId)) {
      const error = new Error('Policy not found or unauthorized.');
      error.statusCode = 404;
      throw error;
    }

    if (!policy.policy_url || !policy.policy_url.startsWith('http')) {
      const error = new Error('Monitoring is only supported for policies with live HTTP/HTTPS URLs.');
      error.statusCode = 400;
      throw error;
    }

    // Update policies table flag
    await policyModel.updateMonitoringEnabled(policyId, true);
    const monRecord = await monitoringModel.upsert({ policyId, frequency, enabled: true });

    return monRecord;
  },

  // Disable monitoring
  async disable({ policyId, userId }) {
    const policy = await policyModel.findById(policyId);
    if (!policy || (policy.user_id && policy.user_id !== userId)) {
      const error = new Error('Policy not found or unauthorized.');
      error.statusCode = 404;
      throw error;
    }

    await policyModel.updateMonitoringEnabled(policyId, false);
    return await monitoringModel.disable(policyId);
  },

  // List monitored policies for user
  async listUserMonitored(userId) {
    return await monitoringModel.findByUserId(userId);
  },

  // Run Check on Single Policy (invoked by Cron or "Test Monitoring Now" Button)
  async checkPolicyForDrift(policyId, options = {}) {
    let mon = await monitoringModel.findByPolicyId(policyId);

    // If policy exists but monitoring record hasn't been initialized yet, auto-initialize
    if (!mon) {
      const policy = await policyModel.findById(policyId);
      if (!policy) {
        logger.warn(`Cannot check monitoring: Policy ${policyId} not found.`);
        return null;
      }
      await policyModel.updateMonitoringEnabled(policyId, true);
      await monitoringModel.upsert({ policyId, frequency: 'weekly', enabled: true });
      mon = await monitoringModel.findByPolicyId(policyId);
    }

    logger.info(`Running drift check for: ${mon.policy_title} (${mon.policy_url})...`);

    try {
      const previousHash = mon.content_hash;
      let newText = null;
      let newHash = null;

      if (options.simulateChange) {
        // Simulated drift testing mode
        logger.info(`Simulated drift requested for test of policy: ${mon.policy_title}`);
        const currentVersion = mon.current_version_id
          ? await policyVersionModel.findById(mon.current_version_id)
          : null;
        const baseText = currentVersion?.extracted_text || `Privacy Policy for ${mon.policy_title}. We collect standard personal data.`;
        const amendment =
          options.addedClause ||
          `Telemetry and Advertising Notice: We may now share hashed user identifiers, persistent advertising IDs, and browsing device fingerprint telemetry with authorized third-party marketing affiliates and global analytics brokers. Data is retained for 7 years unless deletion is explicitly requested under statutory DPDP provisions.`;
        newText = `${baseText}\n\n[UPDATED AMENDMENT - ${new Date().toISOString()}]\n${amendment}`;
      } else {
        // Real live extraction from web URL
        if (!mon.policy_url || !mon.policy_url.startsWith('http')) {
          return {
            changed: false,
            error: 'Policy does not have a valid HTTP/HTTPS URL to monitor.',
          };
        }

        const scrapeResult = await policyExtractionService.extractFromUrl(mon.policy_url);
        newHash = scrapeResult.contentHash;
        newText = scrapeResult.extractedText;

        if (previousHash && previousHash === newHash) {
          logger.info(`Policy "${mon.policy_title}" is unchanged.`);
          await monitoringModel.updateLastChecked(policyId, false);

          const currentAnalysis = mon.current_version_id
            ? await analysisModel.findByVersionId(mon.current_version_id)
            : null;
          const currentScore = currentAnalysis?.overall_score
            ? parseFloat(currentAnalysis.overall_score).toFixed(1)
            : 'N/A';

          const checkedAt = new Date();
          const emailNotificationsEnabled = mon.email_notifications !== false;
          let emailSent = false;
          if (mon.user_email && emailNotificationsEnabled) {
            emailSent = await notificationService.sendPolicyCleanEmail(mon.user_email, {
              policyName: mon.policy_title,
              score: currentScore,
              policyUrl: mon.policy_url,
              checkedAt,
            });
          } else if (mon.user_email && !emailNotificationsEnabled) {
            logger.info(`Skipping clean-status email for "${mon.policy_title}": email_notifications disabled for user ${mon.user_id}.`);
          }

          return {
            changed: false,
            message: 'Policy verified. Content SHA-256 hash matches previous audit. No changes detected.',
            lastChecked: checkedAt,
            emailSent,
            emailNotificationsEnabled,
          };
        }
      }

      logger.warn(`🚨 Policy Drift Detected for "${mon.policy_title}"! Re-analyzing...`);

      // 1. Fetch previous analysis for comparative diffing
      const previousAnalysis = mon.current_version_id
        ? await analysisModel.findByVersionId(mon.current_version_id)
        : null;

      const oldScoreDisplay = previousAnalysis?.overall_score
        ? parseFloat(previousAnalysis.overall_score).toFixed(1)
        : '5.0';

      // 2. Re-analyze policy:
      //    - Real check: persists new version & analysis into PostgreSQL
      //    - Simulation: runs in-memory ONLY so real policy baseline & history stay untouched
      let newAnalysis;
      if (options.simulateChange) {
        const extractedFactsData = await privacyFactExtractionService.extractFacts(newText, 'general');
        const riskAssessment = riskAssessmentService.calculateRisk(extractedFactsData);
        newAnalysis = {
          policy: { versionNumber: mon.version_number || 1 },
          score: riskAssessment.score,
          data_collection: extractedFactsData.data_collection || {},
          data_sharing: extractedFactsData.data_sharing || {},
          tracking: extractedFactsData.tracking || {},
          retention: extractedFactsData.retention || {},
          user_rights: extractedFactsData.user_rights || {},
        };
      } else {
        newAnalysis = await policyService.analyzePolicy({
          userId: mon.user_id,
          url: mon.policy_url,
          text: newText,
        });
      }

      const newScoreValue = newAnalysis.score?.value ? (newAnalysis.score.value / 10).toFixed(1) : (parseFloat(newAnalysis.overall_score) || 4.5).toFixed(1);
      const newRiskLevel = newAnalysis.score?.riskLevel || newAnalysis.risk_level || 'Moderate';
      const newVersionNum = newAnalysis.policy?.versionNumber || (mon.version_number ? mon.version_number + 1 : 2);

      // 3. Detect category-specific changes across the 5 core privacy pillars
      const changes = [];
      const prevColl = previousAnalysis?.data_collection?.summary || '';
      const newColl = newAnalysis.data_collection?.summary || '';
      if (prevColl !== newColl && newColl) {
        changes.push({ category: 'Data Collection', detail: newColl });
      }

      const prevShare = previousAnalysis?.data_sharing?.summary || '';
      const newShare = newAnalysis.data_sharing?.summary || '';
      if (prevShare !== newShare && newShare) {
        changes.push({ category: 'Third-Party Sharing', detail: newShare });
      }

      const prevTrack = previousAnalysis?.tracking?.summary || '';
      const newTrack = newAnalysis.tracking?.summary || '';
      if (prevTrack !== newTrack && newTrack) {
        changes.push({ category: 'Tracking & Telemetry', detail: newTrack });
      }

      const prevRet = previousAnalysis?.retention?.summary || '';
      const newRet = newAnalysis.retention?.summary || '';
      if (prevRet !== newRet && newRet) {
        changes.push({ category: 'Data Retention', detail: newRet });
      }

      const prevRights = previousAnalysis?.user_rights?.summary || '';
      const newRights = newAnalysis.user_rights?.summary || '';
      if (prevRights !== newRights && newRights) {
        changes.push({ category: 'User Rights', detail: newRights });
      }

      // Default meaningful changes if category diff is clean
      if (changes.length === 0) {
        changes.push({
          category: 'Policy Provisions',
          detail: 'Terms, security disclosures, and governing privacy clauses were updated in this version.',
        });
      }

      // 4. Generate AI summary explaining what changed and potential privacy impact
      let aiChangeSummary = `A new revision (v${newVersionNum}.0) was detected for ${mon.policy_title}. New Trust Score: ${newScoreValue}/10 (${newRiskLevel} Risk).`;
      let privacyImpact = newRiskLevel;

      try {
        const systemPrompt = 'You are an authoritative Privacy Policy Drift Auditor. Return clean JSON only with fields "summary" and "privacy_impact".';
        const userPrompt = `Compare the previous and new version of "${mon.policy_title}":
Key detected changes:
${changes.map((c) => `- [${c.category}]: ${c.detail}`).join('\n')}

Previous Score: ${oldScoreDisplay}/10
New Score: ${newScoreValue}/10 (${newRiskLevel} Risk)

Provide:
1. "summary": A concise 2-sentence summary explaining exactly what changed and what it means for user privacy.
2. "privacy_impact": A rating ("Low", "Medium", or "High") with a 1-sentence explanation of user risk.`;

        const aiRes = await aiService.executeWithFallback(systemPrompt, userPrompt);
        if (aiRes && aiRes.summary) {
          aiChangeSummary = aiRes.summary;
          privacyImpact = formatImpactText(aiRes.privacy_impact, newRiskLevel);
        }
      } catch (aiErr) {
        logger.warn(`AI drift summary fallback used: ${aiErr.message}`);
      }

      const isSimulated = Boolean(options.simulateChange);

      // 5. Update monitoring timestamps (do NOT overwrite last_changed for simulated tests)
      await monitoringModel.updateLastChecked(policyId, !isSimulated);

      // 6. Create Alert in Database (distinct type & [TEST / SIMULATED] label for simulations)
      const alert = await alertModel.create({
        userId: mon.user_id,
        policyId: mon.policy_id,
        type: isSimulated ? 'simulated_drift' : 'policy_drift',
        title: isSimulated
          ? `🧪 [TEST / SIMULATED] Privacy Policy Drift: ${mon.policy_title}`
          : `🚨 Privacy Policy Drift: ${mon.policy_title}`,
        message: isSimulated
          ? `[TEST / SIMULATED — Real baseline unchanged] ${aiChangeSummary} (Simulated Score: ${newScoreValue}/10, Impact: ${privacyImpact})`
          : `${aiChangeSummary} (Trust Score: ${newScoreValue}/10, Impact: ${privacyImpact})`,
      });

      // 7. Dispatch Email Notification (only if user's email_notifications preference is enabled)
      const emailNotificationsEnabled = mon.email_notifications !== false;
      let emailSent = false;
      if (mon.user_email && emailNotificationsEnabled) {
        emailSent = await notificationService.sendPolicyDriftEmail(mon.user_email, {
          policyName: mon.policy_title,
          changeSummary: `${aiChangeSummary}\n\nKey changes:\n${changes.map((c) => `• ${c.category}: ${c.detail}`).join('\n')}`,
          oldScore: oldScoreDisplay,
          newScore: newScoreValue,
          policyUrl: mon.policy_url,
          isSimulated,
        });
      } else if (mon.user_email && !emailNotificationsEnabled) {
        logger.info(`Skipping drift alert email for "${mon.policy_title}": email_notifications disabled for user ${mon.user_id}.`);
      }

      return {
        changed: true,
        isSimulated,
        baselinePreserved: isSimulated,
        message: isSimulated
          ? `[TEST / SIMULATED] Drift simulation completed. Real policy baseline (v${mon.version_number || 1}.0) was NOT modified.`
          : `Policy drift detected! Version v${newVersionNum}.0 generated.`,
        aiSummary: aiChangeSummary,
        privacyImpact,
        changes,
        newVersion: isSimulated ? null : newVersionNum,
        simulatedScore: isSimulated ? newScoreValue : undefined,
        newScore: newScoreValue,
        riskLevel: newRiskLevel,
        alertId: alert.id,
        lastChecked: new Date(),
        emailSent,
        emailNotificationsEnabled,
      };
    } catch (err) {
      logger.error(`Error during drift check for ${mon.policy_title}: ${err.message}`);
      return { changed: false, error: err.message };
    }
  },

  // Clear only simulated test alerts without touching real monitoring history
  async clearSimulationData({ userId, policyId = null }) {
    return await alertModel.deleteSimulatedByUserId(userId, policyId);
  },
};

export default monitoringService;
