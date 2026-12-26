import aiService from './ai.service.js';
import logger from '../utils/logger.js';

export const personaExplanationService = {
  // Generate persona-specific explanations without mutating factual evidence or score
  async generateExplanation({ facts, collectedTypes, sharingRecipients, trackingMethods, retention, rights, security, score, persona = 'general' }) {
    const normPersona = (persona || 'general').toLowerCase();
    logger.info(`Synthesizing persona-oriented privacy explanation for: ${normPersona.toUpperCase()}`);

    // Service-neutral role openings: persona defines WHO the reader is, not WHAT service they use.
    const roleOpenings = {
      student: 'As a student using this service,',
      parent: 'As a parent evaluating this service for your family,',
      employee: 'As an employee considering or using this service,',
      business: 'As a business user evaluating this service,',
      general: 'As an everyday user of this service,',
    };

    const personaGuidelines = {
      student: `Start naturally with "${roleOpenings.student}..." adapted to the actual service described in the facts (e.g. streaming, messaging, cloud, etc.).
Do NOT assume the user uses the service for college communication, assignments, or coursework unless the policy itself is for an educational or messaging platform (and even then, label study groups only as a hypothetical example).
Focus on relevant disclosed practices (collection, sharing, retention, user rights), potential implications for a student, and what is not disclosed.`,
      parent: `Start naturally with "${roleOpenings.parent}..." adapted to the actual service described in the facts.
Focus on children's data, age provisions, parental consent, and family privacy controls ONLY when supported by the policy. Explicitly state "Not disclosed in the analyzed policy." when absent.`,
      employee: `Start naturally with "${roleOpenings.employee}..." adapted to the actual service described in the facts.
Focus on personal vs. work account separation and workplace/employer access ONLY when disclosed. Do not assume employer monitoring exists unless disclosed.`,
      business: `Start naturally with "${roleOpenings.business}..." adapted to the actual service described in the facts.
Focus on vendor sharing, retention, security safeguards, and optional contractual considerations (like DPAs/SLAs) if handling organizational data.`,
      general: `Start naturally with "${roleOpenings.general}..." adapted to the actual service described in the facts.
Focus on everyday personal data collection, sharing, retention, and clearly label general security advice as outside the policy.`,
    };

    const targetGuideline = personaGuidelines[normPersona] || personaGuidelines.general;

    const systemPrompt = `You are PrivyLens AI, an objective, evidence-grounded privacy analyst.
You are explaining an analyzed privacy policy to a user whose persona is: "${normPersona.toUpperCase()}".

CRITICAL GROUNDING RULES:
1. Begin "whatItMeansForYou" naturally from the selected user's role as shown in Persona Guidance.
2. Use ONLY the Analyzed Policy Facts provided below.
3. Clearly distinguish: (a) explicitly disclosed practices, (b) what is not disclosed, and (c) potential implications for this persona.
4. NEVER invent tracking, location collection, campus monitoring, student loan profiling, advertising, or sharing practices absent from the facts.
5. The persona ONLY changes framing and tailored recommendations — NEVER alter the risk score or invent new findings.

Persona Guidance:
${targetGuideline}

Output a single valid JSON object strictly matching this schema:
{
  "whatItMeansForYou": "Role-based opening paragraph + what disclosed practices mean for this persona + what is not disclosed",
  "notDisclosed": ["List of relevant items not disclosed in the analyzed policy"],
  "recommendationStatus": "Safe to Use | Proceed with Caution | High Risk Action Required | No specific persona-related concern identified from the available evidence.",
  "personaQuestions": {
    "whatDoesItCollect": "Summary of collected data elements from facts, or 'Not disclosed in the analyzed policy'",
    "whyDoesItCollect": "Specified processing purposes from facts, or 'Not disclosed in the analyzed policy'",
    "whoReceivesIt": "Disclosed recipients from facts, or 'Not disclosed in the analyzed policy'",
    "howLongKept": "Disclosed retention period and erasure conditions, or 'Not disclosed in the analyzed policy'",
    "doesItTrackMe": "Disclosed tracking/cookies/location practices, or 'Not disclosed in the analyzed policy'",
    "whatRightsDoIHave": "Disclosed user rights, or 'Not disclosed in the analyzed policy'",
    "biggestConcerns": ["Only concerns supported by the analyzed facts; empty array if none"],
    "positivePractices": ["Only safeguards supported by the analyzed facts; empty array if none"],
    "personaImpact": "Direct grounded advice for this user persona",
    "whatShouldIDo": ["3 practical, role-tailored recommendations grounded in disclosed controls and rights"]
  }
}`;

    const userPrompt = `Analyzed Policy Facts:
- Risk Score: ${score.display} (${score.riskLevel})
- Collected Data: ${collectedTypes.length ? collectedTypes.join(', ') : 'Not disclosed'}
- Sharing Recipients: ${sharingRecipients.length ? sharingRecipients.join(', ') : 'Not disclosed'}
- Tracking Methods: ${trackingMethods.length ? trackingMethods.join(', ') : 'Not disclosed'}
- Retention: ${retention.duration_statement || 'Not disclosed in the analyzed policy'} (Erasure on request: ${retention.erasure_upon_request ?? 'Not disclosed'})
- Rights: ${rights.length ? rights.join(', ') : 'Not disclosed'}
- Security: ${security.length ? security.join(', ') : 'Not disclosed'}`;

    try {
      const result = await aiService.executeWithFallback(systemPrompt, userPrompt);
      return result;
    } catch (e) {
      logger.warn(`Persona synthesis fallback: ${e.message}`);
      const collectedStr = collectedTypes.length ? collectedTypes.join(', ') : 'Not disclosed in the analyzed policy';
      const sharingStr = sharingRecipients.length ? sharingRecipients.join(', ') : 'Not disclosed in the analyzed policy';
      const trackingStr = trackingMethods.length ? trackingMethods.join(', ') : 'Not disclosed in the analyzed policy';
      const rightsStr = rights.length ? rights.join(', ') : 'Not disclosed in the analyzed policy';
      const retentionStr = retention.duration_statement || 'Not disclosed in the analyzed policy';
      const opening = roleOpenings[normPersona] || roleOpenings.general;

      return {
        whatItMeansForYou: `${opening} this service carries a ${score.display} (${score.riskLevel}) risk score. Disclosed collection: ${collectedStr}. Disclosed sharing: ${sharingStr}. Any practices not listed here are not disclosed in the analyzed policy.`,
        recommendationStatus: score.value > 60 ? 'High Risk Action Required' : score.value <= 30 ? 'Safe to Use' : 'Proceed with Caution',
        personaQuestions: {
          whatDoesItCollect: collectedStr,
          whyDoesItCollect: 'Service operation and disclosed purposes in the policy text',
          whoReceivesIt: sharingStr,
          howLongKept: retentionStr,
          doesItTrackMe: trackingStr,
          whatRightsDoIHave: rightsStr,
          biggestConcerns: sharingRecipients.length > 0 ? [`Data sharing disclosed: ${sharingStr}`] : [],
          positivePractices: security.length > 0 ? [`Disclosed security: ${security.join(', ')}`] : [],
          personaImpact: `Review the disclosed collection and sharing practices above for your ${normPersona} use case.`,
          whatShouldIDo: [
            'Review the disclosed account privacy settings and permissions',
            rights.length > 0 ? `Exercise disclosed rights (${rightsStr})` : 'Contact the service regarding data access or deletion',
            'Keep sensitive personal or organizational records separate if controls are limited',
          ],
        },
      };
    }
  },
};

export default personaExplanationService;
