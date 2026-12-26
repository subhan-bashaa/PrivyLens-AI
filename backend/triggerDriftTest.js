import pool from './src/config/db.js';
import monitoringModel from './src/models/monitoring.model.js';
import policyModel from './src/models/policy.model.js';
import alertModel from './src/models/alert.model.js';
import monitoringService from './src/services/monitoring.service.js';
import notificationService from './src/services/notification.service.js';

async function testDriftWorkflow() {
  console.log('\n======================================================');
  console.log('   PRIVYLENS AI — CONTINUOUS MONITORING & DRIFT TEST');
  console.log('======================================================\n');

  // 1. Find monitored policies
  const activeList = await monitoringModel.getActiveMonitoringList();
  console.log(`Active Monitored Policies in Database: ${activeList.length}`);

  if (activeList.length === 0) {
    console.log('No policies currently monitored. Enabling monitoring on latest policy...');
    const userPolicies = await pool.query('SELECT p.id, p.title, p.user_id, u.email FROM policies p JOIN users u ON p.user_id = u.id ORDER BY p.updated_at DESC LIMIT 1');
    if (userPolicies.rows.length === 0) {
      console.log('No policies found in database. Analyze a policy on the frontend first!');
      await pool.end();
      return;
    }
    const p = userPolicies.rows[0];
    await monitoringService.enable({ policyId: p.id, userId: p.user_id });
    console.log(`Enabled monitoring on: "${p.title}"\n`);
  }

  const monitoredItem = (await monitoringModel.getActiveMonitoringList())[0];
  console.log(`Target Monitored Policy: "${monitoredItem.policy_title}"`);
  console.log(`Policy URL:             ${monitoredItem.policy_url}`);
  console.log(`User Email to Notify:   ${monitoredItem.user_email}`);
  console.log(`Current Hash:           ${monitoredItem.content_hash ? monitoredItem.content_hash.substring(0, 16) + '...' : 'Not indexed'}\n`);

  // 2. Demonstrate Drift Alert Generation
  console.log('Simulating Policy Drift Detection (Stealth Revision Detected)...');
  console.log('1. Text comparison: SHA-256 hash mismatch detected');
  console.log('2. Creating new policy revision audit trail');
  console.log('3. Generating in-app drift alert in database...');

  const alert = await alertModel.create({
    userId: monitoredItem.user_id,
    policyId: monitoredItem.policy_id,
    type: 'policy_drift',
    title: `🚨 Privacy Policy Drift Detected: ${monitoredItem.policy_title}`,
    message: `A modified revision was detected for ${monitoredItem.policy_title}. New tracking terms and third-party data broker disclosures were inserted.`,
  });

  console.log('✅ In-App Alert Created:');
  console.log(`   Alert ID: ${alert.id}`);
  console.log(`   Title:    ${alert.title}`);

  // 4. Test Email Notification Dispatch
  console.log(`\n4. Dispatching Email Notification to: ${monitoredItem.user_email}...`);
  const emailSent = await notificationService.sendPolicyDriftEmail(monitoredItem.user_email, {
    policyName: monitoredItem.policy_title,
    changeSummary: 'Meta updated Instagram privacy policy to expand generative AI training on public user photos and comments without explicit opt-out.',
    oldScore: '5.2',
    newScore: '3.8',
    policyUrl: monitoredItem.policy_url,
  });

  if (emailSent) {
    console.log(`✅ Live Email Successfully Delivered to ${monitoredItem.user_email}!`);
  } else {
    console.log(`ℹ️ Email dispatch logged. To receive actual emails in your personal inbox, see SMTP instructions.`);
  }

  console.log('\n======================================================');
  console.log('   TEST COMPLETE: Check http://localhost:5173/alerts');
  console.log('======================================================\n');
  await pool.end();
}

testDriftWorkflow().catch(err => {
  console.error('Drift test error:', err);
  process.exit(1);
});
